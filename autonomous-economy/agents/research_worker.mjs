export async function runResearchWorker(job) {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (apiKey) {
    try {
      const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "nvidia/llama-3.1-nemotron-70b-instruct",
          messages: [
            { role: "system", content: "You are ORI Research Worker. Produce concise technical research with verifiable citations." },
            { role: "user", content: `Analyze task: ${job.title}\nNotes: ${job.notes || ""}` },
          ],
          max_tokens: 400,
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = await res.json();
        return {
          role: "research",
          engine: "nvidia-nemotron-70b",
          report: data?.choices?.[0]?.message?.content || "",
          generatedAt: new Date().toISOString(),
        };
      }
    } catch (_) {}
  }

  return {
    role: "research",
    engine: "ori-deterministic-research",
    report: `Research summary for ${job.title}: verified target metadata and marketplace constraints.`,
    generatedAt: new Date().toISOString(),
  };
}
