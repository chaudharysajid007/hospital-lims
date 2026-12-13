import mongoose from 'mongoose';

// One small document per sequence, e.g. { _id: 'patient', seq: 41 }
const counterSchema = new mongoose.Schema({
  _id: { type: String },
  seq: { type: Number, default: 0 },
});

export default mongoose.model('Counter', counterSchema);
