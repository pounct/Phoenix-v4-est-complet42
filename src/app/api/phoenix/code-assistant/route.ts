/**
 * Phoenix Code Assistant Agent API
 * 
 * Test endpoint for the reference implementation
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  getCodeAssistantAgent,
  createCodeAssistantAgent,
} from '@/lib/phoenix/agents/code-assistant';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action') || 'status';

  try {
    const agent = getCodeAssistantAgent();

    switch (action) {
      case 'status':
        return NextResponse.json({
          success: true,
          status: agent.getStatus(),
        });

      case 'test-analyze': {
        const code = searchParams.get('code') || 'function add(a, b) { return a + b; }';
        const result = await agent.analyzeCode(code);
        return NextResponse.json({ success: true, result });
      }

      case 'test-generate': {
        const desc = searchParams.get('desc') || 'a function to sort an array';
        const lang = searchParams.get('lang') || 'typescript';
        const result = await agent.generateCode(desc, lang);
        return NextResponse.json({ success: true, result });
      }

      case 'test-review': {
        const code = searchParams.get('code') || 'function add(a, b) { return a + b; }';
        const result = await agent.reviewCode(code);
        return NextResponse.json({ success: true, result });
      }

      default:
        return NextResponse.json(
          { success: false, error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, goal, code, description, language, context } = body;

    // Create fresh agent for testing
    const agent = createCodeAssistantAgent({
      enableLearning: true,
      enableGovernance: true,
      enableTracing: true,
    });

    await agent.initialize();

    switch (action) {
      case 'process': {
        if (!goal) {
          return NextResponse.json(
            { success: false, error: 'Missing goal' },
            { status: 400 }
          );
        }
        const result = await agent.process(goal, context || {});
        return NextResponse.json({ success: true, result });
      }

      case 'analyze': {
        if (!code) {
          return NextResponse.json(
            { success: false, error: 'Missing code' },
            { status: 400 }
          );
        }
        const result = await agent.analyzeCode(code);
        return NextResponse.json({ success: true, result });
      }

      case 'generate': {
        if (!description) {
          return NextResponse.json(
            { success: false, error: 'Missing description' },
            { status: 400 }
          );
        }
        const result = await agent.generateCode(description, language);
        return NextResponse.json({ success: true, result });
      }

      case 'review': {
        if (!code) {
          return NextResponse.json(
            { success: false, error: 'Missing code' },
            { status: 400 }
          );
        }
        const result = await agent.reviewCode(code);
        return NextResponse.json({ success: true, result });
      }

      default:
        return NextResponse.json(
          { success: false, error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
