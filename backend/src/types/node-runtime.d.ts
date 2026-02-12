declare module 'node:http' {
  export interface IncomingMessage {
    method?: string;
    url?: string;
    headers: Record<string, string | undefined>;
    on(event: 'data', listener: (chunk: { toString(encoding?: string): string }) => void): this;
    on(event: 'end', listener: () => void): this;
    on(event: 'error', listener: (error: Error) => void): this;
    on(event: 'close', listener: () => void): this;
  }

  export interface ServerResponse {
    statusCode: number;
    setHeader(name: string, value: string): void;
    write(data: string): void;
    end(data?: string): void;
  }

  export interface Server {
    listen(port: number, host?: string): void;
    close(callback?: (error?: Error) => void): void;
  }

  export function createServer(
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
  ): Server;
}

declare module 'node:url' {
  interface URLSearchParamsLike {
    get(name: string): string | null;
  }

  export class URL {
    constructor(url: string, base?: string);
    pathname: string;
    searchParams: URLSearchParamsLike;
  }
}

declare const process: {
  env: Record<string, string | undefined>;
};
