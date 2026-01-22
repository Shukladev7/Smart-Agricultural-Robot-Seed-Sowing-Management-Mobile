import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  SafeAreaView,
} from "react-native";
import { Stack } from "expo-router";

interface Message {
  id: string;
  text: string;
  sender: "user" | "bot";
}

export default function ChatBotScreen() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome-message",
      text: "Hello! I'm Kshyap. How can I help you today?",
      sender: "bot",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const flatListRef = useRef<FlatList>(null);

const sendMessage = async () => {
  if (!input.trim()) return;

  const userMsg: Message = {
    id: Date.now().toString(),
    text: input,
    sender: "user",
  };
  setMessages((prev) => [...prev, userMsg]);
  setInput("");
  setLoading(true);

  try {
    // <-- use the URL that you tested with curl
    const res = await fetch("https://gemini-dusky-seven.vercel.app/api/gemini", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: userMsg.text, language: "en" }),
    });

    const data = await res.json();
    const botMsg: Message = {
      id: Date.now().toString() + "-bot",
      text: data.reply || "Sorry, I didn't understand that.",
      sender: "bot",
    };

    setMessages((prev) => [...prev, botMsg]);
  } catch (err: any) {
    // show the actual error so we can diagnose (do this only temporarily)
    console.error("Fetch error:", err);
    const botMsg: Message = {
      id: Date.now().toString() + "-bot",
      text: "Error: " + (err?.message || JSON.stringify(err)),
      sender: "bot",
    };
    setMessages((prev) => [...prev, botMsg]);
  } finally {
    setLoading(false);
  }
};


  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (flatListRef.current) {
      flatListRef.current.scrollToEnd({ animated: true });
    }
  }, [messages]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen
        options={{
          title: "Kshyap AI",
          headerStyle: { backgroundColor: "#25D366" },
          headerTintColor: "#fff",
          headerTitleStyle: { fontWeight: "600", fontSize: 18 },
        }}
      />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}
      >
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <View
              style={[
                styles.message,
                item.sender === "user" ? styles.userMsg : styles.botMsg,
              ]}
            >
              <Text
                style={[
                  styles.msgText,
                  item.sender === "user" && styles.userMsgText,
                ]}
              >
                {item.text}
              </Text>
            </View>
          )}
          contentContainerStyle={{ flexGrow: 1, padding: 10 }}
        />

        <View style={styles.inputArea}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder="Type your message..."
            placeholderTextColor="#888"
            multiline={true}
            maxLength={500}
            returnKeyType="send"
            onSubmitEditing={sendMessage}
            blurOnSubmit={false}
          />
          <TouchableOpacity style={styles.sendBtn} onPress={sendMessage}>
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.sendText}>➤</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#f9f9f9" },
  container: { flex: 1, backgroundColor: "#f9f9f9" },
  chatArea: { padding: 10, flexGrow: 1 },
  message: {
    marginVertical: 5,
    padding: 10,
    borderRadius: 10,
    maxWidth: "80%",
  },
  userMsg: {
    alignSelf: "flex-end",
    backgroundColor: "#25D366",
  },
  botMsg: {
    alignSelf: "flex-start",
    backgroundColor: "#DCF8C6",
  },
  msgText: { color: "#000" },
  userMsgText: { color: "#fff" },
  inputArea: {
    flexDirection: "row",
    padding: 10,
    borderTopWidth: 1,
    borderColor: "#ddd",
    backgroundColor: "#fff",
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 10,
    marginRight: 10,
    maxHeight: 100,
    minHeight: 40,
    textAlignVertical: "top",
  },
  sendBtn: {
    backgroundColor: "#25D366",
    padding: 12,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  sendText: { color: "#fff", fontSize: 16 },
});
