package com.skills.chat.controller;

import com.skills.chat.model.ChatInMessage;
import com.skills.chat.model.ChatOutMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.stereotype.Controller;

/** Content is relayed as received; the page must render it as text, never as HTML. */
@Slf4j
@Controller
public class MessageController {

    @MessageMapping("/receive")
    @SendTo("/chat/send")
    public ChatOutMessage handle(ChatInMessage message) {
        return new ChatOutMessage(message.getMessage());
    }

    @MessageMapping("/isTyping")
    @SendTo("/chat/typing")
    public ChatOutMessage handleIsTyping(ChatInMessage message) {
        return new ChatOutMessage(message.getMessage());
    }

    @MessageMapping("/newUserJoined")
    @SendTo("/chat/newUser")
    public ChatOutMessage handleNewUserJoined(ChatInMessage message) {
        return new ChatOutMessage(message.getMessage());
    }

    @MessageExceptionHandler
    @SendTo("/chat/errors")
    public ChatOutMessage handleException(Throwable exception) {
        log.warn("Could not handle chat message", exception);
        return new ChatOutMessage("Message could not be processed");
    }
}
