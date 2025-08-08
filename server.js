const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const cors = require("cors");
const compression = require("compression");
require("dotenv").config();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(cors());
app.use(compression({ threshold: 1024 }));

const db = require("./db");

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// Register User
app.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Missing fields" });
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const sql = "INSERT INTO users (name, email, password) VALUES (?, ?, ?)";
    const params = [name, email, hashedPassword];

    const [result] = await db.execute(sql, params);
    res.json({ message: "User registered successfully", userId: result.insertId });
  } catch (err) {
    res.status(500).json({ message: "Registration failed" });
  }
});

// Login User
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Missing fields" });
    }
    const sql = "SELECT * FROM users WHERE email = ?";
    const [rows] = await db.execute(sql, [email]);

    if (!rows || rows.length === 0) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    const user = rows[0];
    const isValid = await bcrypt.compare(password, user.password);

    if (!isValid) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = jwt.sign({ userId: user.id }, process.env.SECRET_KEY || "insecure_dev_secret", { expiresIn: "7d" });
    res.json({ token, userId: user.id, email: user.email });
  } catch (err) {
    res.status(500).json({ message: "Login failed" });
  }
});

// Auth middleware
function getAuthToken(req) {
  const header = req.headers["authorization"];
  if (!header) return null;
  if (header.startsWith("Bearer ")) return header.slice(7);
  return header; // fallback if token sent raw
}

// Protected route
app.get("/protected", async (req, res) => {
  const token = getAuthToken(req);
  if (!token) return res.status(403).json({ message: "Unauthorized" });

  jwt.verify(token, process.env.SECRET_KEY || "insecure_dev_secret", (err, decoded) => {
    if (err) return res.status(403).json({ message: "Unauthorized" });
    res.json({ message: "Protected content", userId: decoded.userId });
  });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
