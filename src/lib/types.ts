import type { JSONContent } from "@tiptap/core";

export type ShareRole = "viewer" | "editor";
export type Role = "owner" | ShareRole;

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  role: Role;
  ownerName: string;
  updatedAt: string;
  updatedByName: string;
  sharedWith: number;
}

export interface FullDocument extends DocumentSummary {
  ownerId: string;
  content: JSONContent;
  version: number;
}

export interface Share extends User {
  role: ShareRole;
}
