-- AXY-57：长期记忆独立库初始化（独立于业务库与 AgentScope 框架库）。
CREATE DATABASE studybuddy_memory;
\connect studybuddy_memory
CREATE EXTENSION IF NOT EXISTS vector;