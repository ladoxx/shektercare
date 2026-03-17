import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import cron from 'node-cron';

import authRouter from './routes/auth.js';
import sheltersRouter from './routes/shelters.js';
import sectionsRouter from './routes/sections.js';
import cagesRouter from './routes/cages.js';
import dogsRouter from './routes/dogs.js';
import usersRouter from './routes/users.js';
import reportsRouter from './routes/reports.js';
import dashboardRouter from './routes/dashboard.js';
import contentRouter from './routes/content.js';
import uploadRouter from './routes/upload.js';
import volunteersRouter from './routes/volunteers.js';
import systemRouter from './routes/system.js';
import fosterRouter from './routes/foster.js';
import backupRouter, { createBackup } from './routes/backup.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

app.use(cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const uploadsPath = path.join(__dirname, '..', 'uploads');
app.use('/uploads', express.static(uploadsPath));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRouter);
app.use('/api/shelters', sheltersRouter);
app.use('/api/sections', sectionsRouter);
app.use('/api/cages', cagesRouter);
app.use('/api/dogs', dogsRouter);
app.use('/api/users', usersRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/content', contentRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/volunteers', volunteersRouter);
app.use('/api/system', systemRouter);
app.use('/api/foster', fosterRouter);
app.use('/api/backup', backupRouter);

app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Uploads directory: ${uploadsPath}`);
});

// 매주 월요일 새벽 3시에 자동 백업
cron.schedule('0 3 * * 1', () => {
  try {
    const filename = createBackup();
    console.log(`[Backup] 주간 자동 백업 완료: ${filename}`);
  } catch (e) {
    console.error('[Backup] 자동 백업 실패:', e);
  }
});

export default app;
