# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Java extension for translation functionality. Repo currently empty — initial setup phase.

## Conventions

- Java source in standard Maven/Gradle layout (`src/main/java/`, `src/test/java/`)
- Use Java naming conventions: camelCase methods, PascalCase classes, UPPER_SNAKE constants
- Write unit tests for translation logic and extension boundary behavior
- Keep extension interface decoupled from provider implementations
- Favor dependency injection over service locator patterns