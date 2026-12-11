import { S3Client } from '@aws-sdk/client-s3';

export function connectR2(purpose: 'playback' | 'upload' = 'playback') {
  const {
    ARLIX_R2_ACCOUNT_ID: accountId,
    ARLIX_R2_BUCKET: bucket,
  } = process.env;
  const accessKeyId = purpose === 'upload' ? process.env.ARLIX_R2_UPLOAD_ACCESS_KEY_ID : process.env.ARLIX_R2_ACCESS_KEY_ID;
  const secretAccessKey = purpose === 'upload' ? process.env.ARLIX_R2_UPLOAD_SECRET_ACCESS_KEY : process.env.ARLIX_R2_SECRET_ACCESS_KEY;
  if (!accountId || !/^[a-f0-9]{32}$/i.test(accountId) || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error('ARLIX R2 configuration is missing or invalid.');
  }
  const client = new S3Client({
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    region: 'auto',
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  return { bucket, client };
}
