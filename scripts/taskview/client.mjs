// TaskView HTTP API 客户端:只经本机 SSH 端口转发访问,不打印 token。

export class TaskViewHttpError extends Error {
  constructor(message, { status, method, path, body } = {}) {
    super(message);
    this.name = "TaskViewHttpError";
    this.status = status;
    this.method = method;
    this.path = path;
    this.body = body;
  }
}

function normalizeTask(task) {
  if (!task || typeof task !== "object") return task;
  return {
    ...task,
    id: Number(task.id),
    goalId: Number(task.goalId ?? task.goal_id),
    statusId:
      task.statusId === null || task.statusId === undefined
        ? null
        : Number(task.statusId),
  };
}

export class TaskViewClient {
  constructor(config, fetchImpl = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  async request(method, apiPath, { body, query } = {}) {
    const url = new URL(`${this.config.url}${apiPath}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null) continue;
        url.searchParams.set(key, String(value));
      }
    }
    const headers = { Authorization: `Bearer ${this.config.token}` };
    const init = { method, headers, signal: AbortSignal.timeout(15000) };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await this.fetchImpl(url, init);
    } catch (error) {
      throw new Error(
        `无法连接 TaskView(${this.config.url}):${error?.message ?? error}。请确认已完成本地 SSH 端口转发(ssh studybuddy-dev)`,
      );
    }

    const text = await response.text();
    let parsed = null;
    if (text.trim()) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }
    if (!response.ok) {
      const detail = (text || "").replace(/\s+/g, " ").slice(0, 300);
      throw new TaskViewHttpError(
        `TaskView API ${method} ${apiPath} 失败(HTTP ${response.status})${detail ? `:${detail}` : ""}`,
        { status: response.status, method, path: apiPath, body: detail },
      );
    }
    if (
      parsed &&
      typeof parsed === "object" &&
      Object.hasOwn(parsed, "response")
    ) {
      return parsed.response;
    }
    return parsed;
  }

  async listGoals() {
    const result = await this.request("GET", "/module/goals");
    return Array.isArray(result) ? result : [];
  }

  async resolveGoal() {
    const goals = await this.listGoals();
    if (this.config.goalId) {
      const goal = goals.find((item) => Number(item.id) === this.config.goalId);
      if (!goal)
        throw new Error(
          `TaskView 中找不到 TASKVIEW_GOAL_ID=${this.config.goalId}`,
        );
      return goal;
    }
    const wanted = this.config.goalName.toLowerCase();
    const matches = goals.filter(
      (item) =>
        String(item.name ?? "").toLowerCase() === wanted && !item.archive,
    );
    if (matches.length === 0) {
      throw new Error(
        `TaskView 中找不到项目 "${this.config.goalName}"(可设置 TASKVIEW_GOAL_NAME 或 TASKVIEW_GOAL_ID)`,
      );
    }
    if (matches.length > 1) {
      throw new Error(
        `TaskView 中存在多个同名项目 "${this.config.goalName}":${matches.map((item) => item.id).join(",")};请设置 TASKVIEW_GOAL_ID`,
      );
    }
    return matches[0];
  }

  async listStatuses(goalId) {
    const result = await this.request("POST", "/module/kanban/fetch-statuses", {
      body: { goalId },
    });
    return Array.isArray(result) ? result : [];
  }

  async resolveStatuses(goalId) {
    const statuses = await this.listStatuses(goalId);
    const byName = new Map(
      statuses.map((item) => [String(item.name).trim(), item]),
    );
    const resolved = {};
    for (const [state, name] of Object.entries(this.config.statusNames)) {
      const status = byName.get(name);
      if (!status) {
        throw new Error(
          `TaskView 项目 ${goalId} 缺少状态列 "${name}"(用于 ${state});现有状态列:${statuses.map((item) => item.name).join(", ")}。可用 TASKVIEW_STATUS_* 环境变量覆盖映射`,
        );
      }
      resolved[state] = status;
    }
    return resolved;
  }

  async listTags(goalId) {
    const result = await this.request("GET", "/module/tags");
    const tags = Array.isArray(result) ? result : [];
    return tags.filter(
      (tag) => Number(tag.goalId ?? tag.goal_id) === Number(goalId),
    );
  }

  async ensureTag(goalId, name, color = "#64748b") {
    const tags = await this.listTags(goalId);
    const existing = tags.find((tag) => String(tag.name) === name);
    if (existing) return existing;
    const created = await this.request("POST", "/module/tags", {
      body: { name, color, goalId },
    });
    if (!created || created.id === undefined) {
      throw new Error(`TaskView 创建标签失败:${name}`);
    }
    return created;
  }

  async listTasks(goalId) {
    const result = await this.request("GET", "/module/tasks", {
      query: {
        goalId,
        componentId: -1401,
        page: 0,
        showCompleted: 1,
        firstNew: 0,
        ignoreCompleted: "true",
        unlimited: "true",
      },
    });
    return Array.isArray(result) ? result.map(normalizeTask) : [];
  }

  async fetchTask(taskId) {
    const result = await this.request(
      "GET",
      `/module/tasks/${encodeURIComponent(taskId)}`,
    );
    return result ? normalizeTask(result) : null;
  }

  async createTask(payload) {
    const result = await this.request("POST", "/module/tasks", {
      body: payload,
    });
    if (!result) throw new Error("TaskView 创建任务失败:响应为空");
    return normalizeTask(result);
  }

  async updateTask(payload) {
    const result = await this.request("PATCH", "/module/tasks", {
      body: payload,
    });
    return result ? normalizeTask(result) : null;
  }

  async toggleTag(tagId, taskId) {
    return this.request("PATCH", "/module/tags/toggle", {
      body: { tagId, taskId },
    });
  }

  async listEdges(goalId) {
    const result = await this.request(
      "GET",
      `/module/graph/${encodeURIComponent(goalId)}`,
    );
    if (!Array.isArray(result)) return [];
    return result.map((edge) => ({
      ...edge,
      id: Number(edge.id),
      goalId: Number(edge.goalId ?? edge.goal_id),
      fromTaskId: Number(edge.fromTaskId ?? edge.from_task_id),
      toTaskId: Number(edge.toTaskId ?? edge.to_task_id),
    }));
  }

  async addEdge(source, target) {
    const result = await this.request("POST", "/module/graph", {
      body: { source, target },
    });
    if (!result || result.id === undefined)
      throw new Error(`TaskView 添加依赖边失败:${source} -> ${target}`);
    return {
      ...result,
      id: Number(result.id),
      fromTaskId: Number(result.fromTaskId ?? result.from_task_id ?? source),
      toTaskId: Number(result.toTaskId ?? result.to_task_id ?? target),
    };
  }

  async deleteEdge(edgeId) {
    return this.request(
      "DELETE",
      `/module/graph/${encodeURIComponent(edgeId)}`,
    );
  }

  async fetchTaskHistory(taskId) {
    const result = await this.request(
      "GET",
      `/module/tasks/${encodeURIComponent(taskId)}/history`,
    );
    if (Array.isArray(result)) return result;
    if (result && Array.isArray(result.history)) return result.history;
    return [];
  }
}
