import { rispondi } from "../lib/db.js";

export default async function handler(req, res) {
  await rispondi(res, "disegni", false);
}
