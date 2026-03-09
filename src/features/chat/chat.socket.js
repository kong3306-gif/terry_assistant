export function attachChatSocket({
  io,
  chatStore,
  createChatRouter,
}) {
  if (!io) throw new Error("io is required");
  if (!chatStore) throw new Error("chatStore is required");
  if (!createChatRouter) throw new Error("createChatRouter is required");

  io.on("connection", async (socket) => {
    console.log("클라이언트 연결됨:", socket.id);

    const history = await chatStore.loadHistory();
    socket.emit("history", history);

    // ✅ server.js에서 완성된 router 받아오기
    const chatRouter = createChatRouter();

    socket.on("user_message", async (payload) => {
      try {
        await chatRouter(socket, payload);
      } catch (err) {
        console.error("user_message error:", err);
        const saved = await chatStore.appendChat(
          "assistant",
          "죄송해요 주인님, 서버에서 오류가 발생했어요."
        );
        io.emit("assistant_message", saved);
      }
    });
  });
}