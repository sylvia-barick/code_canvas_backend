import express from "express"
import cors from "cors"
import dotenv from "dotenv"
import rateLimit from "express-rate-limit"
import NodeCache from "node-cache"
import crypto from "crypto"
import compareQueue from "./queue.js"

dotenv.config()

const app = express()

// IMPORTANT: Fix for Render / proxy environments
app.set("trust proxy", 1)

app.use(cors())

// Allow large base64 images
app.use(express.json({ limit: "50mb" }))

// Cache results for 24 hours
const cache = new NodeCache({ stdTTL: 86400 })

// Rate limit (5 comparisons per day per IP)
const limiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  max: 5,
  message: { error: "Daily limit exceeded. You can only compare 5 times a day." }
})

app.use("/compare", limiter)

// Health route (optional but useful)
app.get("/", (req, res) => {
  res.send("Code Canvas Backend Running 🚀")
})

app.post("/compare", async (req, res) => {

  const { imageADataUrl, imageBDataUrl } = req.body

  if (!imageADataUrl || !imageBDataUrl) {
    return res.status(400).json({
      error: "imageADataUrl and imageBDataUrl are required."
    })
  }

  try {

    // Create cache key from images
    const cacheKey = crypto
      .createHash("sha256")
      .update(imageADataUrl + imageBDataUrl)
      .digest("hex")

    // Return cached result if available
    if (cache.has(cacheKey)) {
      return res.json(cache.get(cacheKey))
    }

    // Add job to queue
    const job = await compareQueue.add({
      imageADataUrl,
      imageBDataUrl
    })

    // Wait for result
    const result = await job.finished()

    // Store in cache
    cache.set(cacheKey, result)

    res.json(result)

  } catch (err) {
    console.error(err)

    res.status(500).json({
      error: "Failed to compare images"
    })
  }
})

app.listen(process.env.PORT || 5000, () => {
  console.log("Server running")
})
