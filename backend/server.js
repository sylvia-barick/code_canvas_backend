import express from "express"
import cors from "cors"
import dotenv from "dotenv"
import rateLimit from "express-rate-limit"
import NodeCache from "node-cache"
import crypto from "crypto"
import compareQueue from "./queue.js"

dotenv.config()

const app = express()

app.use(cors())
app.use(express.json({ limit: "50mb" })) // Support large base64 images

const cache = new NodeCache({ stdTTL: 86400 })

const limiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000,
    max: 5,
    message: { error: "Daily limit exceeded. You can only compare 5 times a day." }
})

app.use("/compare", limiter)

app.post("/compare", async (req, res) => {

    const { imageADataUrl, imageBDataUrl } = req.body

    if (!imageADataUrl || !imageBDataUrl) {
        return res.status(400).json({ error: "imageADataUrl and imageBDataUrl are required." })
    }

    // Using crypto hash as inputs are large base64 strings
    const cacheKey = crypto.createHash("sha256").update(imageADataUrl + imageBDataUrl).digest("hex")

    if (cache.has(cacheKey)) {
        return res.json(cache.get(cacheKey))
    }

    try {
        const job = await compareQueue.add({ imageADataUrl, imageBDataUrl })

        const result = await job.finished()

        cache.set(cacheKey, result)

        res.json(result)
    } catch (err) {
        console.error(err)
        res.status(500).json({ error: "Failed to compare images" })
    }
})

app.listen(process.env.PORT || 5000, () => {
    console.log("Server running")
})
