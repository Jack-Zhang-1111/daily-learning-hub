import { pipeline } from '@xenova/transformers';

let embedder: any = null;

async function getEmbedder() {
  if (!embedder) {
    console.log('Loading BGE-M3 embedding model...');
    embedder = await pipeline('feature-extraction', 'Xenova/bge-m3', { quantized: true });
    console.log('BGE-M3 model loaded');
  }
  return embedder;
}

export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  const embedder = await getEmbedder();
  const results: number[][] = [];
  const batchSize = 8;
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const output = await embedder(batch, { pooling: 'mean', normalize: true });
    for (let j = 0; j < batch.length; j++) {
      const slice = output.data.slice(j * output.shape[1], (j + 1) * output.shape[1]) as number[];
      const embedding = Array.from(slice);
      results.push(embedding);
    }
  }
  return results;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function findSimilarGroups(
  embeddings: number[][],
  threshold = 0.85
): number[][] {
  const n = embeddings.length;
  const visited = new Array(n).fill(false);
  const groups: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;
    const group = [i];
    visited[i] = true;
    for (let j = i + 1; j < n; j++) {
      if (visited[j]) continue;
      if (cosineSimilarity(embeddings[i], embeddings[j]) >= threshold) {
        group.push(j);
        visited[j] = true;
      }
    }
    groups.push(group);
  }
  return groups;
}
