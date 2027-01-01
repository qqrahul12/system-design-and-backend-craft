var stompClient = null;
var socket = null;
var typingTimer = null;
var TYPING_DEBOUNCE_MS = 300;

// Messages come from other users: always insert them with .text(), never as HTML.
function textRow(text) {
    return $("<tr>").append($("<td>").text(text));
}

function setConnected(connected) {
    $("#connect").prop("disabled", connected);
    $("#disconnect").prop("disabled", !connected);
    $("#join").prop("disabled", !connected);
    if (connected) {
        $("#conversation").show();
    }
    else {
        $("#conversation").hide();
    }
    $("#greetings").html("");
}

function connect() {
    console.log('Connect function started');
    socket = new SockJS('/ws');
    stompClient = Stomp.over(socket);
    stompClient.connect({}, function (frame) {
        setConnected(true);
        console.log('Connected: ' + frame);
        stompClient.subscribe('/chat/send', function (greeting) {
            showGreeting(JSON.parse(greeting.body).content);
        });
        
        stompClient.subscribe('/chat/typing', function (greeting) {
            showTyping(JSON.parse(greeting.body).content);
        });

        stompClient.subscribe('/chat/newUser', function (greeting) {
            showJoinedName(JSON.parse(greeting.body).content);
        })
    });
}

function disconnect() {
    if (stompClient !== null) {
        stompClient.disconnect();
    }
    setConnected(false);
    console.log("Disconnected");
}

function sendName() {
    clearTimeout(typingTimer);
    stompClient.send("/app/receive", {}, JSON.stringify({'message': $("#message").val()}));
}

function showGreeting(message) {
    $("#chatMessages").append(textRow(message));
    $("#typingUpdates").html("<tr><td>&nbsp;</td></tr>");
}

function showTyping(message) {
	$("#typingUpdates").html("<tr><td>Someone is typing...</td></tr>");
}

function showJoinedName(message) {
    $("#members").append(textRow(message + " just joined"));
}

$(function () {
    $("form").on('submit', function (e) {
        e.preventDefault();
    });
    $( "#connect" ).click(function () {
        console.log('connect button clicked');
        connect();
    });
    $( "#disconnect" ).click(function() { disconnect(); });
    $( "#send" ).click(function() { sendName(); });
    
    $("#message").keyup(function () {
        clearTimeout(typingTimer);
        typingTimer = setTimeout(function () {
            if (stompClient !== null && stompClient.connected !== false) {
                stompClient.send("/app/isTyping", {}, JSON.stringify({}));
            }
        }, TYPING_DEBOUNCE_MS);
    });
    $("#join").click(function (e) {
        stompClient.send('/app/newUserJoined', {}, JSON.stringify({'message': $("#shortName").val()}));
    })
});

