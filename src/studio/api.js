export async function studioRequest(params = {}, options) {
  const query = new URLSearchParams(params);
  const response = await fetch(`/api/studio?${query}`, options);
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.error || 'The Studio API is unavailable. Run the Vite development server or deploy with Vercel functions.');
  }
  return body;
}
