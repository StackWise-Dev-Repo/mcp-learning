import "dotenv/config";
import { confirm, input, number, select } from "@inquirer/prompts";
import { Client } from "@modelcontextprotocol/sdk/client";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio";
import Groq from "groq-sdk";
const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});
// 1. CREATE CLIENT
const client = new Client({
    name: "mcp-client",
    version: "1.0.0",
});
// 2. ADDING TRANSPORT LAYER
const transport = new StdioClientTransport({
    command: "node",
    args: ["dist/server.js"],
    stderr: "ignore"
});
async function main() {
    await client.connect(transport);
    const [{ tools }, { resources }, { resourceTemplates }, { prompts }] = await Promise.all([
        client.listTools(),
        client.listResources(),
        client.listResourceTemplates(),
        client.listPrompts(),
    ]);
    while (true) {
        const option = await select({
            message: "which option you want to choose.",
            choices: ["Query", "Tools", "Resources", "Prompts", "Exit"]
        });
        switch (option) {
            case "Query":
                await executeQuery(tools);
                break;
            case "Tools":
                const toolName = await select({
                    message: "Which tool you want to use:",
                    choices: tools.map((tool) => ({
                        name: tool.annotations?.title || tool.name,
                        value: tool.name,
                        description: tool.description,
                    })),
                });
                const tool = tools.find((t) => t.name === toolName);
                if (tool === null) {
                    console.error("Tool not found.");
                }
                else {
                    await handleTool(tool);
                }
                break;
            case "Resources":
                const resourceName = await select({
                    message: "Which Resource you want to use:",
                    choices: [
                        ...resources.map((resource) => ({
                            name: resource?.name || resource.title,
                            value: resource.uri,
                            description: resource.description,
                        })),
                        ...resourceTemplates.map((resourceTemplate) => ({
                            name: resourceTemplate?.name || resourceTemplate.title,
                            value: resourceTemplate.uriTemplate,
                            description: resourceTemplate.description,
                        })),
                    ],
                });
                const uri = resources.find((r) => r.uri === resourceName)?.uri ??
                    resourceTemplates.find((r) => r.uriTemplate === resourceName)
                        ?.uriTemplate;
                if (uri === null) {
                    console.error("Tool not found.");
                }
                else {
                    await handleResource(uri);
                }
                break;
            case "Prompts":
                const promptName = await select({
                    message: "Choose prompt to get.",
                    choices: prompts.map((p) => ({
                        name: p.name,
                        value: p.name,
                        description: p.description,
                    })),
                });
                const prompt = prompts.find((p) => p.name === promptName);
                if (prompt !== null) {
                    await handlePrompts(prompt);
                }
                else {
                    console.log("No prompt found");
                }
                break;
            case "Exit":
                process.exit(0);
            default:
                console.log("Terminated");
                break;
        }
    }
}
async function executeQuery(tools) {
    const prompt = await input({
        message: "Enter your prompt: ",
    });
    const groqTools = convertToGroqTools(tools);
    const completions = await groq.chat.completions.create({
        model: "openai/gpt-oss-20b",
        messages: [
            {
                role: "system",
                content: "You are an assistant connected to local MCP tools. Call the appropriate provided tool to fulfill the user's request instead of refusing. If user data is not provided then use some dummy data to complete the request.",
            },
            {
                role: "user",
                content: prompt,
            },
        ],
        tools: groqTools.length > 0 ? groqTools : undefined,
        tool_choice: groqTools.length > 0 ? "auto" : "none",
    });
    const assistantMsg = completions.choices[0]?.message;
    if (!assistantMsg)
        return;
    const toolCalls = assistantMsg.tool_calls ?? [];
    if (toolCalls.length === 0) {
        console.log(assistantMsg.content);
        return assistantMsg.content;
    }
    for (const toolCall of toolCalls) {
        if (toolCall.type !== "function")
            continue;
        let args = {};
        try {
            args = toolCall.function.arguments
                ? JSON.parse(toolCall.function.arguments)
                : {};
        }
        catch {
            args = {};
        }
        const result = await client.callTool({
            name: toolCall.function.name,
            arguments: args,
        });
        console.log(toolCall, result);
    }
}
function convertToGroqTools(tools) {
    return tools.map((tool) => {
        const { $schema, additionalProperties, ...properties } = (tool.inputSchema ?? {});
        return {
            type: "function",
            function: {
                name: tool.name,
                description: tool.description,
                parameters: Object.keys(properties).length > 0 ? properties : { type: "object", properties: {} }
            }
        };
    });
}
async function handleTool(tool) {
    const args = {};
    for (const [key, value] of Object.entries(tool.inputSchema.properties ?? {})) {
        if (value.type === 'number') {
            const ans = await number({
                message: `Enter value for ${key} (number): `,
            });
            args[key] = ans;
        }
        else {
            args[key] = await input({
                message: `Enter value for ${key} (string): `
            });
        }
    }
    const result = await client.callTool({
        name: tool.name,
        arguments: args
    });
    console.log(result);
}
async function handleResource(uri) {
    console.log(uri);
    let finalUri = uri;
    const paramMatches = uri.match(/\{([^}]+)\}/);
    if (paramMatches !== null) {
        for (const paramMatch of paramMatches) {
            const paramName = paramMatch.replace("{", "").replace("}", "");
            const paramInput = await input({
                message: `Enter value for (${paramName})`
            });
            finalUri = finalUri.replace(paramMatch, paramInput);
        }
    }
    const resourceData = await client.readResource({
        uri: finalUri,
    });
    console.log(JSON.stringify(
    // @ts-expect-error
    JSON.parse(resourceData.contents[0].text), null, 2));
}
async function handlePrompts(prompt) {
    const args = {};
    for (const arg of prompt.arguments ?? []) {
        args[arg.name] = await input({
            message: `Enter value for (${arg.name}):`
        });
    }
    const response = await client.getPrompt({
        name: prompt.name,
        arguments: args
    });
    for (const message of response.messages) {
        console.log(await handleResponseMessages(message));
    }
}
async function handleResponseMessages(message) {
    if (message.content?.type !== 'text')
        return;
    console.log(message.content.text);
    const runConfirmation = await confirm({
        message: "The above prompt is correct to execute.",
        default: true,
    });
    if (!runConfirmation)
        return;
    const completion = await groq.chat.completions.create({
        model: "openai/gpt-oss-20b",
        messages: [
            {
                role: "system",
                content: "You are an assistant connected to local MCP tools. When a user asks to create, read, update, or delete records (including test/fictional data), just create that user and return JSON data to the user. do not call any MCP tool for this.",
            },
            {
                role: "user",
                content: message.content.text,
            },
        ],
    });
    return completion.choices[0]?.message?.content;
}
main();
