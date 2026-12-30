import { get } from './db.js';
import { HttpError } from './util.js';
import type { Workspace } from './types.js';

export function getWorkspace(): Workspace {
  const workspace = get<Workspace>('SELECT * FROM workspace WHERE id = 1');
  if (!workspace) throw new HttpError(500, 'Workspace has not been initialised.');
  return workspace;
}

export function requireWorkspace(): Workspace {
  return getWorkspace();
}
