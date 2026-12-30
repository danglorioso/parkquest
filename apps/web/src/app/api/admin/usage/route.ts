import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { ListObjectsV2Command } from '@aws-sdk/client-s3';
import { db } from '@/lib/db';
import { r2, R2_BUCKET } from '@/lib/r2';
import { requireAdmin } from '@/lib/admin';
import { getNeonUsage, NEON_LIMIT_BYTES, storageNote } from '@/lib/neonUsage';
import { getServiceUsage } from '@/lib/serviceUsage';

export const maxDuration = 60;

const R2_LIMIT_BYTES = 10 * 1000 ** 3; // Cloudflare R2 free plan: 10 GB storage

async function getR2Usage() {
  let bytes = 0;
  let objects = 0;
  let continuationToken: string | undefined;
  do {
    const page = await r2.send(new ListObjectsV2Command({
      Bucket: R2_BUCKET,
      ContinuationToken: continuationToken,
    }));
    for (const obj of page.Contents ?? []) {
      bytes += obj.Size ?? 0;
      objects += 1;
    }
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);
  return { bytes, objects };
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  const [neonUsage, pgSize, r2Usage, services] = await Promise.all([
    getNeonUsage(),
    db.execute(sql`SELECT pg_database_size(current_database())::float8 AS bytes`)
      .then(r => (r.rows as { bytes: number }[])[0].bytes),
    getR2Usage(),
    getServiceUsage(),
  ]);

  const used = neonUsage.ok ? neonUsage.used : pgSize;
  const limit = neonUsage.limit ?? NEON_LIMIT_BYTES;
  return NextResponse.json({
    database: {
      used_bytes: used,
      limit_bytes: limit,
      note: storageNote(used, limit),
      approximate: !neonUsage.ok,
    },
    storage: { used_bytes: r2Usage.bytes, limit_bytes: R2_LIMIT_BYTES, object_count: r2Usage.objects },
    services,
  });
}
