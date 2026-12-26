import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { AppError } from "../errors";

export interface AiProvider {
  /** Shown in the UI, so people know where their document text goes. */
  label: string;
  complete(prompt: string): Promise<string>;
}

const unavailable = (message: string) => new AppError(503, "ai_unavailable", message);

/** Picked by AI_PROVIDER. Returns null when AI is off, and the UI then hides the feature. */
export function getProvider(env: NodeJS.ProcessEnv = process.env): AiProvider | null {
  if (env.AI_PROVIDER === "opencode" && !env.VERCEL) {
    return opencode(env.OPENCODE_MODEL || "opencode/nemotron-3.5-super-vl-free");
  }
  if (env.AI_PROVIDER === "http" && env.AI_BASE_URL && env.AI_API_KEY && env.AI_MODEL) {
    return http(env.AI_BASE_URL, env.AI_API_KEY, env.AI_MODEL);
  }
  return null;
}

/** Any OpenAI-compatible chat API. Used by the live site. */
function http(baseUrl: string, apiKey: string, model: string): AiProvider {
  return {
    label: model,
    async complete(prompt) {
      let response: Response;
      try {
        response = await fetch(`${baseUrl.replace(/\/+$/, "")}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] }),
          signal: AbortSignal.timeout(50_000),
        });
      } catch (error) {
        console.error("AI request failed", error);
        throw unavailable("The AI service didn't answer in time. Try again.");
      }
      if (!response.ok) {
        console.error("AI service error", response.status, (await response.text()).slice(0, 500));
        throw unavailable(
          response.status === 429
            ? "The AI service is busy. Try again in a minute."
            : "The AI service returned an error.",
        );
      }
      const body = await response.json().catch(() => null);
      const text = body?.choices?.[0]?.message?.content;
      if (typeof text !== "string" || !text.trim())
        throw unavailable("The AI service sent an empty answer. Try again.");
      return text;
    },
  };
}

/**
 * The opencode CLI on this computer. opencode is a coding agent that can normally read files
 * and run commands, and our prompt holds untrusted text, so every tool is denied and it
 * runs in an empty folder.
 */
function opencode(model: string): AiProvider {
  // The model name reaches a shell on Windows, so allow only plain characters.
  if (!/^[\w./:-]+$/.test(model)) throw new Error("OPENCODE_MODEL has unexpected characters.");
  return {
    label: `${model} on this computer's opencode`,
    async complete(prompt) {
      const cwd = await mkdtemp(path.join(tmpdir(), "folio-ai-"));
      try {
        return await run(model, prompt, cwd);
      } finally {
        await rm(cwd, { recursive: true, force: true }).catch(() => {});
      }
    },
  };
}

function run(model: string, prompt: string, cwd: string): Promise<string> {
  const windows = process.platform === "win32";
  return new Promise((resolve, reject) => {
    // Windows installs opencode as a .cmd file, which Node can start only through a shell.
    const child = spawn("opencode", ["run", "--model", model], {
      cwd,
      shell: windows,
      windowsHide: true,
      env: { ...process.env, OPENCODE_CONFIG_CONTENT: JSON.stringify({ permission: { "*": "deny" } }) },
    });
    let output = "";
    let errors = "";
    const timer = setTimeout(() => {
      // On Windows, killing the shell alone would leave opencode running.
      if (windows && child.pid) spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
      else child.kill("SIGKILL");
      reject(unavailable("The local AI model took too long to answer. Try again."));
    }, 180_000);

    child.stdout.setEncoding("utf8").on("data", (chunk) => (output += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk) => (errors += chunk));
    child.stdin.on("error", () => {}); // the "error" or "close" event below reports the cause
    child.on("error", (error) => {
      clearTimeout(timer);
      console.error("Could not start opencode", error);
      reject(unavailable("The opencode command isn't installed on this computer."));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const text = output.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").trim();
      if (code === 0 && text) return resolve(text);
      console.error("opencode failed", code, errors.slice(-1000));
      reject(unavailable("The local AI model returned an error. Check that opencode works in a terminal."));
    });
    child.stdin.end(prompt); // stdin, because Windows cuts long multi-line arguments
  });
}
