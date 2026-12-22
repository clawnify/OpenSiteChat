// What the widget itself says, in the mascot's language. The owner writes the
// greeting and the questions; these are the words around them, and a Dutch
// mascot with an English "Write a message" under it reads as a bolted-on tool.
// The same languages as the AI label (widget.ts), falling back to English.
// {name}, {email} and {n} are filled in where the text is used.

export interface WidgetText {
  chatWith: string;
  close: string;
  newChat: string;
  write: string;
  send: string;
  email: string;
  emailSend: string;
  thanks: string;
  sent: string;
  failed: string;
  addPhoto: string;
  removePhoto: string;
  photo: string;
  photoUnreadable: string;
  photoTooLarge: string;
  photoType: string;
  tooManyPhotos: string;
  photosOff: string;
  photosFullConversation: string;
  photosFullToday: string;
  empty: string;
  tooLong: string;
  slowDown: string;
  longConversation: string;
}

const TEXT: Record<string, WidgetText> = {
  en: {
    chatWith: "Chat with {name}",
    close: "Close chat",
    newChat: "New conversation",
    write: "Write a message",
    send: "Send message",
    email: "Your email",
    emailSend: "Send",
    thanks: "Thank you. Someone will come back to you at {email}.",
    sent: "Sent. Someone will reply here.",
    failed: "Something went wrong on our side. Please try again.",
    addPhoto: "Add a photo",
    removePhoto: "Remove photo",
    photo: "Photo",
    photoUnreadable: "That photo could not be read. Try another one.",
    photoTooLarge: "That photo is too large. Try a smaller one.",
    photoType: "Only photos can be sent here: JPEG, PNG or WebP.",
    tooManyPhotos: "Up to {n} photos per message.",
    photosOff: "Photos cannot be sent here.",
    photosFullConversation: "This conversation has all the photos it can take.",
    photosFullToday: "No more photos can be sent today. Describe it in words instead.",
    empty: "Say something first.",
    tooLong: "Please keep it under {n} characters.",
    slowDown: "That is a lot of messages at once. Give it a moment.",
    longConversation: "This conversation has run long. Please start a new one.",
  },
  nl: {
    chatWith: "Chat met {name}",
    close: "Chat sluiten",
    newChat: "Nieuw gesprek",
    write: "Typ een bericht",
    send: "Bericht versturen",
    email: "E-mailadres",
    emailSend: "Versturen",
    thanks: "Bedankt. Iemand neemt contact op via {email}.",
    sent: "Verstuurd. Iemand antwoordt hier.",
    failed: "Er ging bij ons iets mis. Probeer het opnieuw.",
    addPhoto: "Foto toevoegen",
    removePhoto: "Foto verwijderen",
    photo: "Foto",
    photoUnreadable: "Deze foto kon niet worden gelezen. Probeer een andere.",
    photoTooLarge: "Deze foto is te groot. Probeer een kleinere.",
    photoType: "Hier kunnen alleen foto's worden verstuurd: JPEG, PNG of WebP.",
    tooManyPhotos: "Maximaal {n} foto's per bericht.",
    photosOff: "Hier kunnen geen foto's worden verstuurd.",
    photosFullConversation: "Dit gesprek heeft het maximale aantal foto's bereikt.",
    photosFullToday: "Vandaag kunnen er geen foto's meer worden verstuurd. Beschrijf het in woorden.",
    empty: "Schrijf eerst iets.",
    tooLong: "Houd het onder de {n} tekens.",
    slowDown: "Dat zijn veel berichten tegelijk. Wacht even.",
    longConversation: "Dit gesprek is erg lang geworden. Begin een nieuw gesprek.",
  },
  de: {
    chatWith: "Chat mit {name}",
    close: "Chat schließen",
    newChat: "Neues Gespräch",
    write: "Nachricht schreiben",
    send: "Nachricht senden",
    email: "E-Mail-Adresse",
    emailSend: "Senden",
    thanks: "Danke. Jemand meldet sich unter {email}.",
    sent: "Gesendet. Jemand antwortet hier.",
    failed: "Bei uns ist etwas schiefgelaufen. Bitte versuchen Sie es erneut.",
    addPhoto: "Foto hinzufügen",
    removePhoto: "Foto entfernen",
    photo: "Foto",
    photoUnreadable: "Dieses Foto konnte nicht gelesen werden. Versuchen Sie ein anderes.",
    photoTooLarge: "Dieses Foto ist zu groß. Versuchen Sie ein kleineres.",
    photoType: "Hier können nur Fotos gesendet werden: JPEG, PNG oder WebP.",
    tooManyPhotos: "Höchstens {n} Fotos pro Nachricht.",
    photosOff: "Hier können keine Fotos gesendet werden.",
    photosFullConversation: "Dieses Gespräch hat die maximale Anzahl an Fotos erreicht.",
    photosFullToday: "Heute können keine Fotos mehr gesendet werden. Beschreiben Sie es in Worten.",
    empty: "Schreiben Sie zuerst etwas.",
    tooLong: "Bitte bleiben Sie unter {n} Zeichen.",
    slowDown: "Das sind viele Nachrichten auf einmal. Warten Sie einen Moment.",
    longConversation: "Dieses Gespräch ist sehr lang geworden. Bitte beginnen Sie ein neues.",
  },
  fr: {
    chatWith: "Discuter avec {name}",
    close: "Fermer la discussion",
    newChat: "Nouvelle conversation",
    write: "Écrire un message",
    send: "Envoyer le message",
    email: "Adresse e-mail",
    emailSend: "Envoyer",
    thanks: "Merci. Quelqu'un vous répondra à {email}.",
    sent: "Envoyé. Quelqu'un vous répondra ici.",
    failed: "Un problème est survenu de notre côté. Veuillez réessayer.",
    addPhoto: "Ajouter une photo",
    removePhoto: "Retirer la photo",
    photo: "Photo",
    photoUnreadable: "Impossible de lire cette photo. Essayez-en une autre.",
    photoTooLarge: "Cette photo est trop lourde. Essayez-en une plus petite.",
    photoType: "Seules les photos peuvent être envoyées ici : JPEG, PNG ou WebP.",
    tooManyPhotos: "{n} photos maximum par message.",
    photosOff: "Les photos ne peuvent pas être envoyées ici.",
    photosFullConversation: "Cette conversation a atteint le nombre maximum de photos.",
    photosFullToday: "Plus aucune photo ne peut être envoyée aujourd'hui. Décrivez-le plutôt.",
    empty: "Écrivez d'abord quelque chose.",
    tooLong: "Restez sous {n} caractères, s'il vous plaît.",
    slowDown: "Cela fait beaucoup de messages à la fois. Patientez un instant.",
    longConversation: "Cette conversation est devenue longue. Commencez-en une nouvelle.",
  },
  es: {
    chatWith: "Chatear con {name}",
    close: "Cerrar chat",
    newChat: "Nueva conversación",
    write: "Escribe un mensaje",
    send: "Enviar mensaje",
    email: "Correo electrónico",
    emailSend: "Enviar",
    thanks: "Gracias. Alguien te responderá en {email}.",
    sent: "Enviado. Alguien responderá aquí.",
    failed: "Algo ha fallado por nuestra parte. Inténtalo de nuevo.",
    addPhoto: "Añadir una foto",
    removePhoto: "Quitar foto",
    photo: "Foto",
    photoUnreadable: "No se pudo leer esa foto. Prueba con otra.",
    photoTooLarge: "Esa foto es demasiado grande. Prueba con una más pequeña.",
    photoType: "Aquí solo se pueden enviar fotos: JPEG, PNG o WebP.",
    tooManyPhotos: "Máximo {n} fotos por mensaje.",
    photosOff: "Aquí no se pueden enviar fotos.",
    photosFullConversation: "Esta conversación ya tiene el máximo de fotos.",
    photosFullToday: "Hoy ya no se pueden enviar más fotos. Descríbelo con palabras.",
    empty: "Escribe algo primero.",
    tooLong: "Mantenlo por debajo de {n} caracteres.",
    slowDown: "Son muchos mensajes a la vez. Espera un momento.",
    longConversation: "Esta conversación se ha alargado. Empieza una nueva.",
  },
  it: {
    chatWith: "Chatta con {name}",
    close: "Chiudi la chat",
    newChat: "Nuova conversazione",
    write: "Scrivi un messaggio",
    send: "Invia messaggio",
    email: "Indirizzo email",
    emailSend: "Invia",
    thanks: "Grazie. Qualcuno ti risponderà a {email}.",
    sent: "Inviato. Qualcuno risponderà qui.",
    failed: "Qualcosa è andato storto da parte nostra. Riprova.",
    addPhoto: "Aggiungi una foto",
    removePhoto: "Rimuovi foto",
    photo: "Foto",
    photoUnreadable: "Impossibile leggere questa foto. Provane un'altra.",
    photoTooLarge: "Questa foto è troppo grande. Provane una più piccola.",
    photoType: "Qui si possono inviare solo foto: JPEG, PNG o WebP.",
    tooManyPhotos: "Massimo {n} foto per messaggio.",
    photosOff: "Qui non si possono inviare foto.",
    photosFullConversation: "Questa conversazione ha raggiunto il numero massimo di foto.",
    photosFullToday: "Oggi non si possono più inviare foto. Descrivilo a parole.",
    empty: "Scrivi prima qualcosa.",
    tooLong: "Resta sotto i {n} caratteri.",
    slowDown: "Sono tanti messaggi tutti insieme. Aspetta un momento.",
    longConversation: "Questa conversazione è diventata lunga. Iniziane una nuova.",
  },
};

export function widgetText(locale: string): WidgetText {
  const lang = (locale || "").toLowerCase().split(/[-_]/)[0];
  return TEXT[lang] ?? TEXT.en;
}

/** Fill {name}-style slots. */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, k: string) => (k in values ? String(values[k]) : all));
}
