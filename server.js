import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import morgan from "morgan";
import Redis from "ioredis";
import { User } from "./models/user.model.js";
import rateLimit from "express-rate-limit";
import cors from "cors";

const connectToDb = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connnected to Mongodb");
  } catch (err) {
    console.error("Error to connect Mongodb", err);
  }
};

connectToDb();

const redis = new Redis(process.env.REDIS_URI);

redis.once("ready", () => {
  console.log("Connected to redis");
});

const app = express();
app.use(morgan("dev"));
app.use(express.json());
app.use(express.static("public"));
app.use(
  cors({
    origin: "https://extra-class.onrender.com/",
    secure: false,
    credentials: true,
  }),
);

const globalLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 10,
  message: {
    error: "Too many requests from this IP, please try again after some time",
  },
  statusCode: 429,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(globalLimiter);
app.set("view engine", "ejs");
app.set("views", "./views");

app.get("/user/:id", async (req, res) => {
  try {
    const cachedUser = await redis.get(`user:${req.params.id}`);
    if (cachedUser) {
      return res.json({
        message: "User fetched from cache",
        data: JSON.parse(cachedUser),
      });
    }
    const user = await User.findOne({ _id: req.params.id });

    await redis.set(`user:${req.params.id}`, JSON.stringify(user), "EX", 60);
    res.json({
      message: "User fetched successfully",
      data: user,
    });
  } catch (err) {
    res.status(500).json({
      error: "Error to fetch user",
    });
  }
});

app.post("/user", async (req, res) => {
  try {
    const newUser = new User(req.body);
    await newUser.save();
    res.status(201).json({
      message: "User created successfully",
      data: newUser,
    });
  } catch (err) {
    res.status(500).json({ error: "Error creating user" });
  }
});

app.get("/", async (req, res) => {
  res.render("index");
});

app.listen(3000, () => {
  console.log("Server is running on port 3000");
});
