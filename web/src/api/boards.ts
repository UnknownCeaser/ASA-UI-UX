import { getJson, postJson } from "./client";
import type { Board } from "./types";

export function listBoards(): Promise<Board[]> {
  return getJson<Board[]>(`/boards`);
}

export function createBoard(name: string): Promise<Board> {
  return postJson<Board>(`/boards`, { name });
}
