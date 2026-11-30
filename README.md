# MCP Client and Server Learning Project

A small TypeScript project for learning how to build a local [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server and connect to it with an interactive client. The server exposes tools, resources, and prompts; the client discovers them over the stdio transport and can use Groq for natural-language queries.

## Features

- **Tool — `create-user`:** adds a user record to the local JSON database.
- **Resources:** reads all users (`users://all`) or an individual profile (`users://{userId}/profile`).
- **Prompt — `create-user-prompt`:** creates a prompt requesting clearly fictional user data for a supplied name.
- **Interactive client:** browse and invoke tools, read resources, run prompts, or enter a natural-language query that lets Groq select an available tool.

## Requirements

- Node.js 20.10 or later
- npm
- A [Groq API key](https://console.groq.com/keys) for the client’s query and prompt-generation features

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file in the project root and add your Groq API key:

   ```dotenv
   GROQ_API_KEY=your_groq_api_key
   ```

3. Compile the TypeScript server:

   ```bash
   npm run server:build
   ```

4. Start the interactive client:

   ```bash
   npm run client:dev
   ```

The client launches `dist/server.js` as a child process over stdio, so build the server before starting the client. The client menu lets you choose **Query**, **Tools**, **Resources**, **Prompts**, or **Exit**.

## Available npm scripts

| Script | Description |
| --- | --- |
| `npm run server:build` | Compile TypeScript into `dist/`. |
| `npm run server:build:watch` | Recompile when TypeScript files change. |
| `npm run server:typecheck` | Type-check without emitting build output. |
| `npm run server:dev` | Run the MCP server directly with `tsx`. |
| `npm run server:watch` | Run the server with `tsx` watch mode. |
| `npm run server:start` | Start the compiled server. |
| `npm run client:dev` | Run the interactive client with `tsx` watch mode. |
| `npm run server:inspect` | Launch the MCP Inspector against the development server. |

## Project layout

```text
src/
  client.ts          Interactive MCP client and Groq integration
  server.ts          MCP server, tool, resources, and prompt
  database/
    db.json          Local JSON file used as the user database
```

## Learning notes

- The server uses the MCP SDK’s stdio transport and registers its tool, resources, and prompt when it starts.
- The client connects to the compiled server, then requests the available tools, resources, resource templates, and prompts.
- The query feature sends the available tool definitions to Groq and invokes any tool calls returned by the model.
- Data is stored locally in `src/database/db.json`; this is a learning example, not a production database.

## Security and data warning

This project is for local learning only. User passwords are stored as plain text in the JSON file, and the sample database may contain realistic-looking personal information. **Before publishing this repository, replace the database contents with entirely fictional test records and never use real passwords or personal data.** Do not commit your `.env` file or share your Groq API key.
