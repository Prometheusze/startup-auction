import { Router } from 'express';
import {
  extractBearerToken,
  getAdminAuthMode,
  setupInitialAdminPassword,
  signToken,
  verifyAdminPasscode,
  verifyToken,
} from '../auth.ts';
import { getTeamById } from '../db.ts';

export const authRouter = Router();

authRouter.get('/admin/status', async (_req, res) => {
  try {
    res.json(await getAdminAuthMode());
  } catch (err) {
    console.error('Failed to check admin auth status:', err);
    res.status(500).json({ error: 'Unable to check admin authentication status.' });
  }
});

authRouter.post('/admin/setup', async (req, res) => {
  try {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = await setupInitialAdminPassword(password);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const token = signToken({ role: 'admin' });
    res.status(201).json({ token, role: 'admin' });
  } catch (err) {
    console.error('Failed to set up initial admin password:', err);
    res.status(500).json({ error: 'Unable to complete initial admin setup.' });
  }
});

authRouter.post('/admin/login', async (req, res) => {
  try {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const mode = await getAdminAuthMode();
    if (mode.needsSetup) {
      res.status(409).json({
        error: 'Admin passcode has not been configured yet. Complete initial setup first.',
      });
      return;
    }
    if (!(await verifyAdminPasscode(passcode))) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    const token = signToken({ role: 'admin' });
    res.json({ token, role: 'admin' });
  } catch (err) {
    console.error('Admin login failed:', err);
    res.status(500).json({ error: 'Unable to verify admin credentials.' });
  }
});

authRouter.get('/me', async (req, res) => {
  try {
    const token = extractBearerToken(req);
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    if (payload.role === 'participant') {
      const team = getTeamById(payload.teamId);
      if (!team || team.sessionId !== payload.sessionId) {
        res.status(401).json({ error: 'Team session expired or removed.' });
        return;
      }
      res.json({
        role: 'participant',
        sessionId: payload.sessionId,
        teamId: team.id,
        teamName: team.name,
        captainName: team.captainName,
      });
      return;
    }
    res.json({ role: 'admin' });
  } catch (err) {
    console.error('Session verification failed:', err);
    res.status(500).json({ error: 'Unable to verify session.' });
  }
});
