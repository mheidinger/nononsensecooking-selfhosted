import {
  GetObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { S3RequestPresigner } from "@aws-sdk/s3-request-presigner";
import { createRequest } from "@aws-sdk/util-create-request";
import { formatUrl } from "@aws-sdk/util-format-url";
import { type HttpRequest } from "@smithy/types";
import NodeCache from "node-cache";

const UPLOAD_URL_TTL_SECONDS = 300;

type SignedUrlOptions =
  | { operation: "get"; expiresIn?: number }
  | { operation: "put"; contentLength: number };

async function signRequest(
  signer: S3RequestPresigner,
  request: HttpRequest,
  expiresIn?: number,
): Promise<string> {
  const signed = await signer.presign(request, { expiresIn });
  return formatUrl(signed);
}

async function getSignedUrl(
  signer: S3RequestPresigner,
  client: S3Client,
  cache: NodeCache,
  bucket: string,
  key: string,
  options: SignedUrlOptions,
): Promise<string> {
  const cacheTTL = options.operation === "get" ? options.expiresIn : undefined;
  if (cacheTTL) {
    const cachedUrl = cache.get<string>(key);
    if (cachedUrl) {
      console.log("Using cached signed URL for ", key);
      return cachedUrl;
    }
  }

  const command =
    options.operation === "put"
      ? new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          // Bind the URL to this byte count; browsers set Content-Length for File bodies.
          ContentLength: options.contentLength,
        })
      : new GetObjectCommand({
          Bucket: bucket,
          Key: key,
        });
  const request = await createRequest(client, command);
  const signedUrl = await signRequest(
    signer,
    request,
    options.operation === "put" ? UPLOAD_URL_TTL_SECONDS : options.expiresIn,
  );
  if (cacheTTL) {
    cache.set(key, signedUrl, cacheTTL);
  }

  return signedUrl;
}

export default function resolveGetSignedUrl(client: S3Client, bucket: string) {
  const signer = new S3RequestPresigner({ ...client.config });
  const cache = new NodeCache();
  return getSignedUrl.bind(null, signer, client, cache, bucket);
}
