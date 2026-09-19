import {
  chmod,
  mkdir,
  readFile,
  writeFile
} from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export interface GoogleTvCertificate {
  key: string;
  cert: string;
}

export interface StoredGoogleTvCredentials {
  version: 1;
  host: string;
  name?: string;
  pairedAt: string;
  certificate: GoogleTvCertificate;
}

export function credentialFileName(host: string): string {
  const safe = host
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "_");

  return `${safe || "unknown-tv"}.json`;
}

export function googleTvCredentialDirectory(): string {
  return join(homedir(), ".mediathing", "google-tv");
}

export function googleTvCredentialPath(host: string): string {
  return join(
    googleTvCredentialDirectory(),
    credentialFileName(host)
  );
}

export async function saveGoogleTvCredentials(
  value: StoredGoogleTvCredentials
): Promise<string> {
  const directory = googleTvCredentialDirectory();
  const path = googleTvCredentialPath(value.host);

  await mkdir(directory, {
    recursive: true,
    mode: 0o700
  });

  await writeFile(
    path,
    `${JSON.stringify(value, null, 2)}\n`,
    {
      encoding: "utf8",
      mode: 0o600
    }
  );

  await chmod(path, 0o600);

  return path;
}

export async function loadGoogleTvCredentials(
  host: string
): Promise<StoredGoogleTvCredentials | undefined> {
  try {
    const raw = await readFile(
      googleTvCredentialPath(host),
      "utf8"
    );

    const parsed = JSON.parse(raw) as StoredGoogleTvCredentials;

    if (
      parsed.version !== 1 ||
      parsed.host !== host ||
      !parsed.certificate?.key ||
      !parsed.certificate?.cert
    ) {
      throw new Error("Invalid stored Google TV credentials");
    }

    return parsed;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return undefined;
    }

    throw error;
  }
}
