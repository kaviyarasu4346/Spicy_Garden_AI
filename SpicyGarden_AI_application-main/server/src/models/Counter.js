import mongoose from "mongoose";

const { Schema, model } = mongoose;

const CounterSchema = new Schema({
  _id: String,
  seq: { type: Number, default: 0 },
});

export default model("Counter", CounterSchema);
