import { ComparisonResult } from "../types";

export const evaluateLandingPages = async (
  imageADataUrl: string,
  imageBDataUrl: string
): Promise<ComparisonResult> => {
  const backendUrl = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

  try {
    const response = await fetch(`${backendUrl}/compare`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        imageADataUrl,
        imageBDataUrl
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Failed to compare images. Please try again later.");
    }

    if (data.isValid === false) {
      return { isValid: false, validationError: data.validationError || "Images are not valid landing pages." };
    }

    return data as ComparisonResult;
  } catch (err: any) {
    console.error("Comparison Error:", err);
    throw new Error(err.message || "Something went wrong comparing the images.");
  }
};
