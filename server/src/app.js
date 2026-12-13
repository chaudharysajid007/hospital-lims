import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { sanitize } from './middleware/sanitize.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import patientRoutes from './routes/patientRoutes.js';
import catalogRoutes from './routes/catalogRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import receivingRoutes from './routes/receivingRoutes.js';
import queueRoutes from './routes/queueRoutes.js';
import resultRoutes from './routes/resultRoutes.js';
import processedRoutes from './routes/processedRoutes.js';
import trackRoutes from './routes/trackRoutes.js';
import reportRoutes from './routes/reportRoutes.js';

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(sanitize);
app.use(morgan('dev'));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, max: 300 }));

app.use(
  '/api/auth/login',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    skipSuccessfulRequests: true,
    message: { message: 'Too many failed login attempts. Try again in 15 minutes.' },
  })
);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/receiving', receivingRoutes);
app.use('/api/queue', queueRoutes);
app.use('/api/results', resultRoutes);
app.use('/api/processed', processedRoutes);
app.use('/api/track', trackRoutes);
app.use('/api/reports', reportRoutes);

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));

app.use((err, req, res, next) => {
  console.error(err);
  let status = err.status || 500;
  let message = err.message;
  if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid ID or value';
  } else if (err.name === 'ValidationError') {
    status = 400;
  }
  res.status(status).json({
    message: status === 500 ? 'Something went wrong on the server' : message,
  });
});

export default app;