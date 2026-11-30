import { Router } from 'express';
import {
  type AuthenticatedRequest,
  type ParticipantTokenPayload,
  requireParticipant,
  signToken,
} from '../auth.ts';
import { quizEngine } from '../quizEngine.ts';

export const publicRouter = Router();
export const participantRouter = Router();

publicRouter.get('/live', async (_req, res) => {
  try {
    res.json(await quizEngine.getPublicSnapshot());
  } catch (err) {
    console.error('[PublicRoute:live]', err);
    res.status(500).json({ error: 'Unable to load live session state.' });
  }
});

participantRouter.post('/join', async (req, res) => {
  try {
    const joinCode = typeof req.body?.joinCode === 'string' ? req.body.joinCode : '';
    const teamName = typeof req.body?.teamName === 'string' ? req.body.teamName : '';
    const captainName = typeof req.body?.captainName === 'string' ? req.body.captainName : '';

    const result = await quizEngine.joinSession(joinCode, teamName, captainName);
    if (result.error || !result.session || !result.team) {
      res.status(result.status ?? 400).json({ error: result.error ?? 'Unable to join session.' });
      return;
    }

    const token = signToken({
      role: 'participant',
      sessionId: result.session.id,
      teamId: result.team.id,
      teamName: result.team.name,
    });

    res.status(201).json({
      token,
      team: {
        id: result.team.id,
        name: result.team.name,
        captainName: result.team.captainName,
        sessionId: result.session.id,
        joinCode: result.session.joinCode,
      },
      snapshot: await quizEngine.getPublicSnapshot(result.team.id),
    });
  } catch (err) {
    console.error('[ParticipantRoute:join]', err);
    res.status(500).json({ error: 'Unable to join quiz session.' });
  }
});

participantRouter.get('/live', requireParticipant, async (req: AuthenticatedRequest, res) => {
  try {
    const payload = req.authPayload as ParticipantTokenPayload;
    res.json(await quizEngine.getPublicSnapshot(payload.teamId));
  } catch (err) {
    console.error('[ParticipantRoute:live]', err);
    res.status(500).json({ error: 'Unable to load participant session.' });
  }
});

participantRouter.post('/answer', requireParticipant, async (req: AuthenticatedRequest, res) => {
  try {
    const payload = req.authPayload as ParticipantTokenPayload;
    const optionIndex = Number(req.body?.optionIndex);

    const result = await quizEngine.submitAnswer(payload.sessionId, payload.teamId, optionIndex);
    if (result.error) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }

    res.status(201).json({
      accepted: true,
      optionIndex: result.optionIndex,
      submittedAt: result.submittedAt,
      elapsedMs: result.elapsedMs,
      snapshot: await quizEngine.getPublicSnapshot(payload.teamId),
    });
  } catch (err) {
    console.error('[ParticipantRoute:answer]', err);
    res.status(500).json({ error: 'Unable to record your answer.' });
  }
});
