import {
  createAndroidRemote,
  RemoteKeyCode
} from "@kud/androidtv-remote";

import {
  loadGoogleTvCredentials,
  saveGoogleTvCredentials
} from "./credentials.js";

export type GoogleTvCommand =
  | "HOME"
  | "BACK"
  | "UP"
  | "DOWN"
  | "LEFT"
  | "RIGHT"
  | "OK"
  | "VOLUME_UP"
  | "VOLUME_DOWN"
  | "MUTE";

const COMMANDS: Record<GoogleTvCommand, number> = {
  HOME: RemoteKeyCode.KEYCODE_HOME,
  BACK: RemoteKeyCode.KEYCODE_BACK,
  UP: RemoteKeyCode.KEYCODE_DPAD_UP,
  DOWN: RemoteKeyCode.KEYCODE_DPAD_DOWN,
  LEFT: RemoteKeyCode.KEYCODE_DPAD_LEFT,
  RIGHT: RemoteKeyCode.KEYCODE_DPAD_RIGHT,
  OK: RemoteKeyCode.KEYCODE_DPAD_CENTER,
  VOLUME_UP: RemoteKeyCode.KEYCODE_VOLUME_UP,
  VOLUME_DOWN: RemoteKeyCode.KEYCODE_VOLUME_DOWN,
  MUTE: RemoteKeyCode.KEYCODE_VOLUME_MUTE
};

export function isGoogleTvCommand(
  value: string
): value is GoogleTvCommand {
  return value.toUpperCase() in COMMANDS;
}

interface RemoteErrorEnvelope {
  value?: unknown;
  message?: {
    remoteKeyInject?: unknown;
  };
}

/**
 * Some Android / Google TV Remote v2 implementations acknowledge a successful
 * key injection by echoing it inside a `remoteError` envelope whose
 * `value === true`. @kud/androidtv-remote currently converts every
 * `remoteError` envelope into an Error event, including this acknowledgement.
 *
 * Be deliberately narrow: only ignore value:true envelopes that contain an
 * echoed remoteKeyInject. Any other protocol error remains fatal.
 */
export function isBenignGoogleTvKeyAck(
  error: unknown
): boolean {
  const message =
    error instanceof Error ? error.message : String(error);

  const prefix = "Remote error: ";

  if (!message.startsWith(prefix)) {
    return false;
  }

  try {
    const payload = JSON.parse(
      message.slice(prefix.length)
    ) as RemoteErrorEnvelope;

    return (
      payload.value === true &&
      payload.message?.remoteKeyInject !== undefined
    );
  } catch {
    return false;
  }
}

export async function pairGoogleTv(
  host: string,
  readPin: () => Promise<string>,
  name?: string
): Promise<string> {
  const remote = createAndroidRemote(host, {
    service_name: "MediaThing",
    manufacturer: "MediaThing",
    model: "MediaThing"
  });

  return new Promise<string>((resolve, reject) => {
    let settled = false;

    const pairingTimeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      remote.stop();
      reject(
        new Error(
          "Timed out waiting for Google TV pairing to complete."
        )
      );
    }, 120_000);

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(pairingTimeout);
      remote.stop();
      reject(error);
    };

    remote.on("secret", () => {
      void readPin()
        .then((pin) => {
          const normalized = pin.trim().toUpperCase();

          if (!/^[0-9A-F]{6}$/.test(normalized)) {
            throw new Error(
              "Google TV pairing PIN must be 6 hexadecimal characters."
            );
          }

          if (!remote.sendCode(normalized)) {
            throw new Error(
              "Google TV rejected the pairing PIN before transmission."
            );
          }
        })
        .catch(fail);
    });

    remote.on("ready", () => {
      void (async () => {
        const certificate = remote.getCertificate();

        const path = await saveGoogleTvCredentials({
          version: 1,
          host,
          name,
          pairedAt: new Date().toISOString(),
          certificate: {
            key: certificate.key,
            cert: certificate.cert
          }
        });

        if (settled) return;
        settled = true;
        clearTimeout(pairingTimeout);
        remote.stop();
        resolve(path);
      })().catch(fail);
    });

    remote.on("error", fail);

    void remote.start().catch(fail);
  });
}

export async function sendGoogleTvCommand(
  host: string,
  command: GoogleTvCommand
): Promise<void> {
  const stored = await loadGoogleTvCredentials(host);

  if (!stored) {
    throw new Error(
      `No saved Google TV pairing for ${host}. Run tv:pair first.`
    );
  }

  const remote = createAndroidRemote(host, {
    cert: stored.certificate,
    service_name: "MediaThing",
    manufacturer: "MediaThing",
    model: "MediaThing"
  });

  await new Promise<void>((resolve, reject) => {
    let settled = false;

    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      remote.stop();
      reject(new Error("Timed out connecting to Google TV."));
    }, 20_000);

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      remote.stop();
      reject(error);
    };

    remote.on("ready", () => {
      try {
        remote.sendKey(COMMANDS[command]);

        setTimeout(() => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          remote.stop();
          resolve();
        }, 450);
      } catch (error) {
        fail(
          error instanceof Error
            ? error
            : new Error(String(error))
        );
      }
    });

    remote.on("unpaired", () => {
      fail(
        new Error(
          "The TV no longer accepts the saved pairing. Pair it again."
        )
      );
    });

    remote.on("error", (error: Error) => {
      if (isBenignGoogleTvKeyAck(error)) {
        return;
      }

      fail(error);
    });

    void remote.start().catch(fail);
  });
}
