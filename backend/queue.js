import Queue from "bull";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

/*
Redis connection
Local → localhost
Production → REDIS_URL (Upstash)
*/
const compareQueue = process.env.REDIS_URL
    ? new Queue("compare-queue", process.env.REDIS_URL)
    : new Queue("compare-queue", {
        redis: { host: "127.0.0.1", port: 6379 }
    });

/*
Collect API keys
*/
const keys = [];
if (process.env.API1) keys.push(process.env.API1);
if (process.env.API2) keys.push(process.env.API2);
if (process.env.API3) keys.push(process.env.API3);
if (process.env.API_KEY) keys.push(process.env.API_KEY);

function getKey() {
    if (keys.length === 0) return null;
    return keys[Math.floor(Math.random() * keys.length)];
}

/*
Structured response schema
*/
const responseSchema = {
    type: Type.OBJECT,
    properties: {
        isValid: { type: Type.BOOLEAN },
        validationError: { type: Type.STRING },

        imageA: {
            type: Type.OBJECT,
            properties: {
                scores: {
                    type: Type.OBJECT,
                    properties: {
                        visualHierarchy: { type: Type.NUMBER },
                        clarityOfMessage: { type: Type.NUMBER },
                        ctaStrength: { type: Type.NUMBER },
                        layoutConsistency: { type: Type.NUMBER },
                        aestheticAppeal: { type: Type.NUMBER }
                    },
                    required: [
                        "visualHierarchy",
                        "clarityOfMessage",
                        "ctaStrength",
                        "layoutConsistency",
                        "aestheticAppeal"
                    ]
                },
                totalScore: { type: Type.NUMBER },
                summary: { type: Type.STRING }
            },
            required: ["scores", "totalScore", "summary"]
        },

        imageB: {
            type: Type.OBJECT,
            properties: {
                scores: {
                    type: Type.OBJECT,
                    properties: {
                        visualHierarchy: { type: Type.NUMBER },
                        clarityOfMessage: { type: Type.NUMBER },
                        ctaStrength: { type: Type.NUMBER },
                        layoutConsistency: { type: Type.NUMBER },
                        aestheticAppeal: { type: Type.NUMBER }
                    },
                    required: [
                        "visualHierarchy",
                        "clarityOfMessage",
                        "ctaStrength",
                        "layoutConsistency",
                        "aestheticAppeal"
                    ]
                },
                totalScore: { type: Type.NUMBER },
                summary: { type: Type.STRING }
            },
            required: ["scores", "totalScore", "summary"]
        },

        overallWinner: { type: Type.STRING },

        visualDifferences: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
        }
    },

    required: ["isValid", "imageA", "imageB", "overallWinner", "visualDifferences"]
};

/*
Convert base64 data URL to mime + data
*/
const parseDataUrl = (dataUrl) => {
    const matches = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!matches) throw new Error("Invalid image format provided.");

    return {
        mimeType: matches[1],
        data: matches[2]
    };
};

/*
Queue worker
Concurrency limit = 5
*/
compareQueue.process(5, async (job) => {

    const { imageADataUrl, imageBDataUrl } = job.data;

    const apiKey = getKey();
    if (!apiKey) {
        throw new Error("No API key configured");
    }

    const ai = new GoogleGenAI({ apiKey });

    const imgA = parseDataUrl(imageADataUrl);
    const imgB = parseDataUrl(imageBDataUrl);

    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
            {
                role: "user",
                parts: [
                    { text: "Compare these two landing page variants (Image A: Control, Image B: Variant) using the JSON schema." },
                    { inlineData: { mimeType: imgA.mimeType, data: imgA.data } },
                    { inlineData: { mimeType: imgB.mimeType, data: imgB.data } }
                ]
            }
        ],
        config: {
            responseMimeType: "application/json",
            responseSchema: responseSchema,
            temperature: 0
        }
    });

    const resultText = response.text;

    if (!resultText) {
        throw new Error("The AI returned an empty response.");
    }

    return JSON.parse(resultText);
});

export default compareQueue;