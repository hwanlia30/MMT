import * as tus from "tus-js-client";
import { supabaseUrl } from "./supabase/env";
import { createClient } from "./supabase/client";

export type UploadHandle = {
  // Resolves with the storage path once the whole file is uploaded.
  done: Promise<string>;
  abort: () => void;
};

// Uploads a large file to Supabase Storage in 6 MB chunks using the tus
// protocol. If the connection drops, tus retries and continues from the last
// finished chunk. If the page is reloaded and the same file is picked again,
// it continues the earlier upload instead of starting over.
export function resumableUpload(
  bucket: string,
  objectName: string,
  file: File,
  onProgress: (fraction: number) => void,
): UploadHandle {
  const supabase = createClient();
  let resolve!: (path: string) => void;
  let reject!: (error: Error) => void;
  const done = new Promise<string>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  let finalName = objectName;

  const upload = new tus.Upload(file, {
    endpoint: `${supabaseUrl}/storage/v1/upload/resumable`,
    // Keep retrying for about 3 minutes, e.g. while a phone switches from
    // Wi-Fi to LTE.
    retryDelays: [0, 1000, 3000, 5000, 10000, 20000, 30000, 30000, 60000],
    // tus normally gives up at once if the browser reports being offline;
    // retry anyway unless the server rejected the request (4xx).
    onShouldRetry: (err) => {
      const status = err.originalResponse?.getStatus() ?? 0;
      return status < 400 || status >= 500 || status === 409 || status === 423;
    },
    chunkSize: 6 * 1024 * 1024, // Supabase requires exactly 6 MB chunks
    uploadDataDuringCreation: true,
    removeFingerprintOnSuccess: true,
    headers: { "x-upsert": "true" },
    metadata: {
      bucketName: bucket,
      objectName,
      contentType: file.type,
      cacheControl: "3600",
    },
    // Long uploads can outlast the 1-hour login token, so attach a fresh
    // token to every chunk.
    onBeforeRequest: async (req) => {
      const { data } = await supabase.auth.getSession();
      if (data.session) req.setHeader("authorization", `Bearer ${data.session.access_token}`);
    },
    onProgress: (sent, total) => onProgress(total ? sent / total : 0),
    onSuccess: () => resolve(finalName),
    onError: (error) => reject(error),
  });

  upload.findPreviousUploads().then((previous) => {
    const earlier = previous.find((p) => p.metadata.bucketName === bucket);
    if (earlier) {
      // Keep the path the earlier attempt was uploading to.
      finalName = earlier.metadata.objectName;
      upload.resumeFromPreviousUpload(earlier);
    }
    upload.start();
  });

  return {
    done,
    abort: () => void upload.abort(),
  };
}

// Reads the video's length in the browser, without uploading it.
export function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      if (Number.isFinite(video.duration) && video.duration > 0) resolve(video.duration);
      else reject(new Error("Could not read the video length."));
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This browser can't read this video. Try exporting it as MP4 (H.264)."));
    };
    video.src = url;
  });
}
