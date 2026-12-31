#!/usr/bin/env node
import { main } from '../skills/vibe-intake/scripts/intake.mjs';

process.exitCode = main(process.argv);
