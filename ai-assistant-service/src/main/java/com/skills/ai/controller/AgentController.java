package com.skills.ai.controller;

import com.skills.ai.agent.AgentExecutionStep;
import com.skills.ai.agent.AgentPersona;
import com.skills.ai.agent.MultiAgentOrchestratorService;
import com.skills.ai.agent.OrchestrationRequest;
import com.skills.ai.agent.OrchestrationResponse;
import com.skills.ai.auth.AuthService;
import com.skills.ai.auth.AuthService.UserProfile;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;
import reactor.core.scheduler.Schedulers;

import java.util.List;

@RestController
@RequestMapping("/api/v1/agents")
@RequiredArgsConstructor
public class AgentController {

    private final MultiAgentOrchestratorService orchestrator;
    private final AuthService auth;

    @GetMapping("/roster")
    public List<AgentPersona> roster() {
        return orchestrator.getAgentRoster();
    }

    /** May buy tickets for the caller, so clients must not repeat it automatically. */
    @PostMapping("/orchestrate")
    public OrchestrationResponse orchestrate(@RequestBody OrchestrationRequest request) {
        return orchestrator.orchestrate(request, auth.requirePermission("AGENT_ORCHESTRATE"));
    }

    /** A preview. Browsers reconnect event streams on their own, so this GET never spends money. */
    @GetMapping(value = "/orchestrate/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<AgentExecutionStep>> preview(@RequestParam String objective,
                                                             @RequestParam(defaultValue = "gemini") String model) {
        UserProfile caller = auth.requirePermission("AGENT_ORCHESTRATE");
        return Flux.<AgentExecutionStep>create(sink -> {
            orchestrator.orchestrate(new OrchestrationRequest(objective, model, null), caller, false, sink::next, () -> true);
            sink.complete();
        }).subscribeOn(Schedulers.boundedElastic())
                .map(s -> ServerSentEvent.builder(s).id(String.valueOf(s.stepIndex())).event("agent-step").build());
    }
}
