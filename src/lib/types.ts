import type { JSONContent } from "@tiptap/core";

export type ShareRole = "viewer" | "editor";
/** What someone who only has the link can do. "editor" still needs a signed-in account. */
export type LinkRole = "none" | ShareRole;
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
  linkRole: LinkRole;
}

export interface Presence {
  /** Other people who have the document open now. */
  people: { id: string; name: string }[];
  version: number;
  updatedByName: string;
}

export interface Share extends User {
  role: ShareRole;
}
