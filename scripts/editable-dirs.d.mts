export function section(text: string, name: string): string;
export function ticks(text: string): string[];
export function isRepoPath(p: string): boolean;
export function testDirs(editable: string): string[];
export function editablePaths(editable: string): string[];
export function isAllowed(path: string, allowed: string[]): boolean;
