// ① 工具说明书：模型只能看到这些
export const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_weather",
      description: "查询某个城市现在的天气",
      parameters: {
        type: "object",
        properties: { city: { type: "string", description: "城市名，比如 北京" } },
        required: ["city"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "set_reminder",
      description: "给老人设置一个提醒，比如喝水、出门带伞",
      parameters: {
        type: "object",
        properties: {
          time: { type: "string", description: "时间，比如 08:30" },
          text: { type: "string", description: "提醒的内容" }
        },
        required: ["time", "text"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "call_family",
      description: "打电话联系家人。只在老人明确要求，或者情况紧急时使用",
      parameters: {
        type: "object",
        properties: { who: { type: "string", description: "联系谁，比如 女儿" } },
        required: ["who"]
      }
    }
  }
];

