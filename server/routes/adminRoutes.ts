import crypto from 'crypto';
import { Router, type Response } from 'express';
import { requireAdmin } from '../auth.ts';
import { quizEngine } from '../quizEngine.ts';
import * as storage from '../db.ts';

export const adminRouter = Router();

adminRouter.use(requireAdmin);

function handleServerError(res: Response, label: string, err: unknown): void {
  console.error(`[AdminRoute:${label}]`, err);
  res.status(500).json({ error: 'Database operation failed. Please try again.' });
}

adminRouter.get('/quizzes', async (_req, res) => {
  try {
    res.json({ quizzes: await storage.listQuizzes() });
  } catch (err) {
    handleServerError(res, 'listQuizzes', err);
  }
});

adminRouter.post('/quizzes', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';

    if (title.length < 2) {
      res.status(400).json({ error: 'Quiz title must be at least 2 characters.' });
      return;
    }

    const quiz = await storage.createQuiz(crypto.randomUUID(), title, description);
    res.status(201).json({ quiz });
  } catch (err) {
    handleServerError(res, 'createQuiz', err);
  }
});

adminRouter.put('/quizzes/:quizId', async (req, res) => {
  try {
    const { quizId } = req.params;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';

    if (title.length < 2) {
      res.status(400).json({ error: 'Quiz title must be at least 2 characters.' });
      return;
    }

    const updated = await storage.updateQuizMeta(quizId, title, description);
    if (!updated) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    quizEngine.syncAfterQuizMutation();
    res.json({ quiz: updated });
  } catch (err) {
    handleServerError(res, 'updateQuiz', err);
  }
});

adminRouter.delete('/quizzes/:quizId', async (req, res) => {
  try {
    const deleted = await storage.deleteQuiz(req.params.quizId);
    if (!deleted) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    quizEngine.syncAfterQuizMutation();
    res.json({ ok: true });
  } catch (err) {
    handleServerError(res, 'deleteQuiz', err);
  }
});

adminRouter.get('/quizzes/:quizId/questions', async (req, res) => {
  try {
    const quiz = await storage.getQuizById(req.params.quizId);
    if (!quiz) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }
    res.json({ quiz, questions: await storage.listQuestionsForQuiz(quiz.id) });
  } catch (err) {
    handleServerError(res, 'getQuestions', err);
  }
});

adminRouter.post('/quizzes/:quizId/questions', async (req, res) => {
  try {
    const quiz = await storage.getQuizById(req.params.quizId);
    if (!quiz) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }

    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 500) : '';
    const rawOptions = Array.isArray(req.body?.options) ? req.body.options : [];
    const correctOptionIndex = Number(req.body?.correctOptionIndex);
    const explanation =
      typeof req.body?.explanation === 'string' ? req.body.explanation.trim().slice(0, 500) : '';
    const id =
      typeof req.body?.id === 'string' && req.body.id.trim().length > 0
        ? req.body.id.trim()
        : crypto.randomUUID();

    if (prompt.length < 4) {
      res.status(400).json({ error: 'Question prompt must be at least 4 characters.' });
      return;
    }
    if (rawOptions.length !== 4) {
      res.status(400).json({ error: 'Exactly 4 answer options (A, B, C, D) are required.' });
      return;
    }

    const cleanOptions = rawOptions.map((o: unknown) =>
      typeof o === 'string' ? o.trim().slice(0, 180) : '',
    );
    if (cleanOptions.some((o: string) => o.length === 0)) {
      res.status(400).json({ error: 'All 4 answer options must be non-empty.' });
      return;
    }
    if (!Number.isInteger(correctOptionIndex) || correctOptionIndex < 0 || correctOptionIndex > 3) {
      res.status(400).json({ error: 'Select one valid correct option (A–D).' });
      return;
    }

    const question = await storage.saveQuestion({
      id,
      quizId: quiz.id,
      prompt,
      options: cleanOptions as [string, string, string, string],
      correctOptionIndex,
      explanation,
    });

    quizEngine.syncAfterQuizMutation();
    res.status(201).json({ question, questions: await storage.listQuestionsForQuiz(quiz.id) });
  } catch (err) {
    handleServerError(res, 'saveQuestion', err);
  }
});

adminRouter.delete('/quizzes/:quizId/questions/:questionId', async (req, res) => {
  try {
    const deleted = await storage.deleteQuestion(req.params.quizId, req.params.questionId);
    if (!deleted) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    quizEngine.syncAfterQuizMutation();
    res.json({ ok: true, questions: await storage.listQuestionsForQuiz(req.params.quizId) });
  } catch (err) {
    handleServerError(res, 'deleteQuestion', err);
  }
});

adminRouter.post('/quizzes/:quizId/questions/reorder', async (req, res) => {
  try {
    const orderedIds = Array.isArray(req.body?.orderedIds)
      ? req.body.orderedIds.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    const questions = await storage.reorderQuestions(req.params.quizId, orderedIds);
    quizEngine.syncAfterQuizMutation();
    res.json({ questions });
  } catch (err) {
    handleServerError(res, 'reorderQuestions', err);
  }
});

adminRouter.get('/live', async (_req, res) => {
  try {
    res.json(await quizEngine.getAdminSnapshot());
  } catch (err) {
    handleServerError(res, 'getLive', err);
  }
});

adminRouter.post('/session/start', async (req, res) => {
  try {
    const quizId = typeof req.body?.quizId === 'string' ? req.body.quizId : '';
    const result = await quizEngine.startSession(quizId);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(await quizEngine.getAdminSnapshot());
  } catch (err) {
    handleServerError(res, 'startSession', err);
  }
});

adminRouter.post('/session/release', async (req, res) => {
  try {
    const questionIndex = Number(req.body?.questionIndex);
    if (!Number.isInteger(questionIndex)) {
      res.status(400).json({ error: 'Valid questionIndex is required.' });
      return;
    }
    const result = await quizEngine.releaseQuestion(questionIndex);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(await quizEngine.getAdminSnapshot());
  } catch (err) {
    handleServerError(res, 'releaseQuestion', err);
  }
});

adminRouter.post('/session/lock', async (_req, res) => {
  try {
    const result = await quizEngine.lockCurrentQuestion();
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(await quizEngine.getAdminSnapshot());
  } catch (err) {
    handleServerError(res, 'lockQuestion', err);
  }
});

adminRouter.post('/session/reveal', async (_req, res) => {
  try {
    const result = await quizEngine.revealCurrentAnswer();
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(await quizEngine.getAdminSnapshot());
  } catch (err) {
    handleServerError(res, 'revealAnswer', err);
  }
});

adminRouter.post('/session/leaderboard', async (_req, res) => {
  try {
    const result = await quizEngine.showLeaderboard();
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(await quizEngine.getAdminSnapshot());
  } catch (err) {
    handleServerError(res, 'showLeaderboard', err);
  }
});

adminRouter.post('/session/lobby', async (_req, res) => {
  try {
    const result = await quizEngine.returnToLobby();
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(await quizEngine.getAdminSnapshot());
  } catch (err) {
    handleServerError(res, 'returnToLobby', err);
  }
});

adminRouter.post('/session/end', async (_req, res) => {
  try {
    const result = await quizEngine.endSession();
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(await quizEngine.getAdminSnapshot());
  } catch (err) {
    handleServerError(res, 'endSession', err);
  }
});

adminRouter.delete('/session/teams/:teamId', async (req, res) => {
  try {
    const result = await quizEngine.kickTeam(req.params.teamId);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json(await quizEngine.getAdminSnapshot());
  } catch (err) {
    handleServerError(res, 'kickTeam', err);
  }
});
