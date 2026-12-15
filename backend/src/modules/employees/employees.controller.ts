import { PLAN_LIMITS } from '../../config/pricing';
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma';
import { UserRole } from '@prisma/client';
import { sanitizeModules } from '../../config/modules';
import { logActivity } from '../../utils/activity';
import { effectivePlan } from '../../utils/plan';

// Owners are created at signup only; a manager manages cashiers and employees, not other managers.
const STAFF_ROLES: string[] = ['MANAGER', 'CASHIER', 'EMPLOYEE'];
const canManage = (actor: UserRole, target: UserRole) => target !== 'OWNER' && (actor === 'OWNER' || target !== 'MANAGER');

export const getAll = async (req: Request, res: Response): Promise<void> => {
  try {
    const employees = await prisma.user.findMany({
      where: { tenantId: req.user!.tenantId },
      select: { id: true, email: true, firstName: true, lastName: true, phone: true, role: true, modules: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: employees });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch employees';
    res.status(500).json({ success: false, message });
  }
};

export const create = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, firstName, lastName, phone, role, modules } = req.body;

    if (!email || !password || !firstName || !lastName) {
      res.status(400).json({ success: false, message: 'email, password, firstName, lastName requis' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ success: false, message: 'Mot de passe trop court (min 6 caractères)' });
      return;
    }
    if (role !== undefined && !STAFF_ROLES.includes(role)) {
      res.status(400).json({ success: false, message: 'Rôle invalide' });
      return;
    }
    if (role === 'MANAGER' && req.user!.role !== 'OWNER') {
      res.status(403).json({ success: false, message: 'Seul le propriétaire peut créer un manager' });
      return;
    }

    const plan = await effectivePlan(req.user!.tenantId);
    const userLimit = PLAN_LIMITS[plan ?? 'STORE']?.users ?? 1;
    const userCount = await prisma.user.count({ where: { tenantId: req.user!.tenantId } });
    if (userCount >= userLimit) {
      res.status(403).json({ success: false, code: 'PLAN_USER_LIMIT', limit: userLimit, message: `Votre offre permet ${userLimit} utilisateur(s)` });
      return;
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(400).json({ success: false, message: 'Cet email est déjà utilisé' });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const employee = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        firstName,
        lastName,
        phone,
        role: role || 'EMPLOYEE',
        // Only the owner decides which modules a staff account sees
        modules: req.user!.role === 'OWNER' ? sanitizeModules(modules) : [],
        tenantId: req.user!.tenantId,
      },
      select: { id: true, email: true, firstName: true, lastName: true, phone: true, role: true, modules: true, isActive: true },
    });

    logActivity(req, 'EMPLOYEE_CREATE', `Compte créé : ${employee.firstName} ${employee.lastName} (${employee.role})`, { type: 'user', id: employee.id });
    res.status(201).json({ success: true, data: employee });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create employee';
    res.status(500).json({ success: false, message });
  }
};

export const update = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const { firstName, lastName, phone, role, isActive, password, modules } = req.body;

    const existing = await prisma.user.findFirst({
      where: { id, tenantId: req.user!.tenantId },
    });

    if (!existing) {
      res.status(404).json({ success: false, message: 'Employé non trouvé' });
      return;
    }

    if (existing.role === 'OWNER') {
      res.status(403).json({ success: false, message: 'Impossible de modifier le propriétaire' });
      return;
    }
    if (!canManage(req.user!.role, existing.role)) {
      res.status(403).json({ success: false, message: 'Seul le propriétaire peut modifier un manager' });
      return;
    }

    if (role !== undefined && !STAFF_ROLES.includes(role)) {
      res.status(403).json({ success: false, message: 'Impossible de promouvoir en propriétaire' });
      return;
    }
    if (role === 'MANAGER' && req.user!.role === 'MANAGER') {
      res.status(403).json({ success: false, message: 'Seul le propriétaire peut créer un manager' });
      return;
    }

    const updateData: { firstName?: string; lastName?: string; phone?: string; role?: UserRole; isActive?: boolean; password?: string; modules?: string[] } = {
      firstName, lastName, phone, role: role as UserRole | undefined, isActive,
    };
    if (modules !== undefined && req.user!.role === 'OWNER') updateData.modules = sanitizeModules(modules);
    if (password && password.length >= 6) {
      updateData.password = await bcrypt.hash(password, 12);
    }

    const employee = await prisma.user.update({
      where: { id },
      data: updateData,
      select: { id: true, email: true, firstName: true, lastName: true, phone: true, role: true, modules: true, isActive: true },
    });

    const changes: string[] = [];
    if (existing.role !== employee.role) changes.push(`rôle ${existing.role} → ${employee.role}`);
    if (existing.isActive !== employee.isActive) changes.push(employee.isActive ? 'réactivé' : 'désactivé');
    if (JSON.stringify(existing.modules) !== JSON.stringify(employee.modules)) changes.push('accès aux modules modifiés');
    if (updateData.password) changes.push('mot de passe changé');
    if (changes.length) logActivity(req, 'EMPLOYEE_UPDATE', `${employee.firstName} ${employee.lastName} : ${changes.join(', ')}`, { type: 'user', id });
    res.json({ success: true, data: employee });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update employee';
    res.status(500).json({ success: false, message });
  }
};

export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const { password } = req.body;
    if (!password || password.length < 6) {
      res.status(400).json({ success: false, message: 'Mot de passe trop court (min 6 caractères)' });
      return;
    }
    const existing = await prisma.user.findFirst({ where: { id, tenantId: req.user!.tenantId } });
    if (!existing) { res.status(404).json({ success: false, message: 'Employé non trouvé' }); return; }
    if (existing.role === 'OWNER') { res.status(403).json({ success: false, message: 'Impossible de modifier le propriétaire' }); return; }
    if (!canManage(req.user!.role, existing.role)) { res.status(403).json({ success: false, message: 'Seul le propriétaire peut modifier un manager' }); return; }
    const hashedPassword = await bcrypt.hash(password, 12);
    await prisma.user.update({ where: { id }, data: { password: hashedPassword } });
    logActivity(req, 'EMPLOYEE_UPDATE', `${existing.firstName} ${existing.lastName} : mot de passe changé`, { type: 'user', id });
    res.json({ success: true, message: 'Mot de passe mis à jour' });
  } catch (error) {
    res.status(500).json({ success: false, message: error instanceof Error ? error.message : 'Error' });
  }
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const existing = await prisma.user.findFirst({
      where: { id, tenantId: req.user!.tenantId },
    });

    if (!existing) {
      res.status(404).json({ success: false, message: 'Employé non trouvé' });
      return;
    }

    if (existing.role === 'OWNER') {
      res.status(403).json({ success: false, message: 'Impossible de supprimer le propriétaire' });
      return;
    }

    await prisma.user.delete({ where: { id } });
    logActivity(req, 'EMPLOYEE_DELETE', `Compte supprimé : ${existing.firstName} ${existing.lastName}`, { type: 'user', id });
    res.json({ success: true, message: 'Employé supprimé' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete employee';
    res.status(500).json({ success: false, message });
  }
};
