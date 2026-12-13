<!-- impeccable:product-schema 1 -->

# Product

## Platform

web

## Users

RUA's owner uses RUA as an always-on personal AI assistant for planning, reasoning,
conversation, and durable recall. The dashboard is an operational surface for that
relationship: it should make active conversation effortless while keeping memory,
model, and session health inspectable when needed.

## Product Purpose

RUA provides a composed, persistent AI assistant backed by live NVIDIA NIM reasoning
and Postgres/pgvector memory. Success means the owner can converse naturally, trust
that relevant memory is recalled, understand current system health, and recover from
connection or authentication problems without losing context.

## Core Capabilities

- Stream an always-on assistant conversation with live reasoning state.
- Persist and retrieve durable facts and episodic conversation context.
- Inspect session health, response latency, token usage, model context, and memory.
- Search semantic memory and review stored facts and recent history.
- Manage memory and inspect the active model configuration.
- Authenticate to the existing RUA backend and report connection failures clearly.

## Operating Model

- The assistant remains available until the user or host process ends it.
- RUA does not terminate its own session.
- The desktop and responsive web dashboard share the same backend behavior.
- Future voice and tool integrations remain separate from the core conversation.

## Accessibility

- The dashboard must be fully operable by keyboard and usable with assistive technology.
- Text and meaningful UI boundaries must meet WCAG AA contrast.
- Motion must respect `prefers-reduced-motion` and never carry essential meaning alone.
- Charts and assistant status require textual equivalents.

## Constraints

- PostgreSQL with pgvector remains the only production memory backend.
- NVIDIA NIM provides chat, reasoning, embedding, and fact extraction.
- The Python CLI and backend remain the source of product behavior; the frontend does
  not invent separate assistant capabilities.
- Visual assets are code-native and interface icons use Lucide. The dashboard does not
  depend on photographic imagery or remote runtime assets.
