// Le stringhe dell'interfaccia, tradotte.
//
// La chiave è l'italiano stesso, non un codice inventato. Tre ragioni, e
// nessuna è di gusto:
//
//   1. **niente si rompe a metà.** Una stringa senza traduzione esce in
//      italiano, che è leggibile, invece che come `nav.dashboard.title`;
//   2. **si estende senza catalogo.** Avvolgere una stringa in `t()` è tutto
//      ciò che serve: non c'è una chiave da inventare né un file da tenere
//      allineato in due posti;
//   3. **una riga = una parola in otto lingue.** Un buco si vede guardando,
//      invece di scoprirlo con la pagina davanti.
//
// La copertura è dichiarata, non presunta: `copertura()` dice quante voci
// esistono e quante ne mancano per lingua. Meglio saperlo qui che dal cliente.

type Riga = Partial<Record<string, string>>;

export const VOCI: Record<string, Riga> = {
  // ── Gruppi della navigazione ──────────────────────────────────────────────
  "NUMERI":   { en: "NUMBERS", pt: "NÚMEROS", "pt-BR": "NÚMEROS", fr: "CHIFFRES", es: "NÚMEROS", de: "ZAHLEN", nl: "CIJFERS" },
  "PRODURRE": { en: "PRODUCE", pt: "PRODUZIR", "pt-BR": "PRODUZIR", fr: "PRODUIRE", es: "PRODUCIR", de: "PRODUZIEREN", nl: "PRODUCEREN" },
  "LAVORO AI": { en: "AI WORK", pt: "TRABALHO IA", "pt-BR": "TRABALHO IA", fr: "TRAVAIL IA", es: "TRABAJO IA", de: "KI-ARBEIT", nl: "AI-WERK" },
  "SISTEMA":  { en: "SYSTEM", pt: "SISTEMA", "pt-BR": "SISTEMA", fr: "SYSTÈME", es: "SISTEMA", de: "SYSTEM", nl: "SYSTEEM" },

  // ── Voci principali ───────────────────────────────────────────────────────
  "Panoramica":    { en: "Overview", pt: "Visão geral", "pt-BR": "Visão geral", fr: "Aperçu", es: "Resumen", de: "Übersicht", nl: "Overzicht" },
  "Dashboard P&L": { en: "P&L dashboard", pt: "Painel P&L", "pt-BR": "Painel P&L", fr: "Tableau P&L", es: "Panel P&L", de: "P&L-Dashboard", nl: "P&L-dashboard" },
  "Domande":       { en: "Questions", pt: "Perguntas", "pt-BR": "Perguntas", fr: "Questions", es: "Preguntas", de: "Fragen", nl: "Vragen" },
  "CPD per coorti": { en: "CPD by cohort", pt: "CPD por coorte", "pt-BR": "CPD por coorte", fr: "CPD par cohorte", es: "CPD por cohorte", de: "CPD nach Kohorte", nl: "CPD per cohort" },
  "Simulatore":    { en: "Simulator", pt: "Simulador", "pt-BR": "Simulador", fr: "Simulateur", es: "Simulador", de: "Simulator", nl: "Simulator" },
  // Portogallo dice «encomendas», il Brasile «pedidos»: è esattamente il tipo
  // di differenza per cui pt-PT e pt-BR stanno separati.
  "Ordini":        { en: "Orders", pt: "Encomendas", "pt-BR": "Pedidos", fr: "Commandes", es: "Pedidos", de: "Bestellungen", nl: "Bestellingen" },
  "Consegne COD":  { en: "COD deliveries", pt: "Entregas à cobrança", "pt-BR": "Entregas no COD", fr: "Livraisons contre remboursement", es: "Entregas contra reembolso", de: "Nachnahme-Lieferungen", nl: "Rembourszendingen" },
  "Soglie CPA":    { en: "CPA thresholds", pt: "Limiares de CPA", "pt-BR": "Limites de CPA", fr: "Seuils de CPA", es: "Umbrales de CPA", de: "CPA-Schwellen", nl: "CPA-drempels" },
  "Inserzioni":    { en: "Ads", pt: "Anúncios", "pt-BR": "Anúncios", fr: "Publicités", es: "Anuncios", de: "Anzeigen", nl: "Advertenties" },
  "Spesa Meta":    { en: "Meta spend", pt: "Investimento Meta", "pt-BR": "Investimento Meta", fr: "Dépense Meta", es: "Gasto en Meta", de: "Meta-Ausgaben", nl: "Meta-uitgaven" },
  "Installazione": { en: "Setup", pt: "Instalação", "pt-BR": "Instalação", fr: "Installation", es: "Instalación", de: "Installation", nl: "Installatie" },

  "Tools":              { en: "Tools", pt: "Ferramentas", "pt-BR": "Ferramentas", fr: "Outils", es: "Herramientas", de: "Tools", nl: "Tools" },
  "Creatività & Video": { en: "Creative & video", pt: "Criativos e vídeo", "pt-BR": "Criativos e vídeo", fr: "Créa & vidéo", es: "Creatividades y vídeo", de: "Creatives & Video", nl: "Creatives & video" },
  "Copy & Pagine":      { en: "Copy & pages", pt: "Copy e páginas", "pt-BR": "Copy e páginas", fr: "Copy & pages", es: "Copy y páginas", de: "Copy & Seiten", nl: "Copy & pagina's" },
  "Mercato & Angle":    { en: "Market & angles", pt: "Mercado e ângulos", "pt-BR": "Mercado e ângulos", fr: "Marché & angles", es: "Mercado y ángulos", de: "Markt & Angles", nl: "Markt & angles" },
  "COD & Consegna":     { en: "COD & delivery", pt: "Cobrança e entrega", "pt-BR": "COD e entrega", fr: "Contre-remboursement & livraison", es: "Contra reembolso y entrega", de: "Nachnahme & Lieferung", nl: "Rembours & levering" },
  "Numeri & Scala":     { en: "Numbers & scale", pt: "Números e escala", "pt-BR": "Números e escala", fr: "Chiffres & scale", es: "Números y escala", de: "Zahlen & Skalierung", nl: "Cijfers & schaal" },
  "Simulatore cassa & stock": { en: "Cash & stock simulator", pt: "Simulador de caixa e stock", "pt-BR": "Simulador de caixa e estoque", fr: "Simulateur trésorerie & stock", es: "Simulador de caja y stock", de: "Liquiditäts- und Bestandssimulator", nl: "Cash- en voorraadsimulator" },

  "Motori e budget":  { en: "Engines & budget", pt: "Motores e orçamento", "pt-BR": "Motores e orçamento", fr: "Moteurs & budget", es: "Motores y presupuesto", de: "Engines & Budget", nl: "Engines & budget" },
  "Claude via MCP":   { en: "Claude via MCP", pt: "Claude via MCP", "pt-BR": "Claude via MCP", fr: "Claude via MCP", es: "Claude vía MCP", de: "Claude über MCP", nl: "Claude via MCP" },
  "Collegamenti MCP": { en: "MCP connections", pt: "Ligações MCP", "pt-BR": "Conexões MCP", fr: "Connexions MCP", es: "Conexiones MCP", de: "MCP-Verbindungen", nl: "MCP-verbindingen" },
  "Modelli e app":    { en: "Models & apps", pt: "Modelos e apps", "pt-BR": "Modelos e apps", fr: "Modèles & apps", es: "Modelos y apps", de: "Modelle & Apps", nl: "Modellen & apps" },

  "Bibbia":        { en: "Brand bible", pt: "Bíblia da marca", "pt-BR": "Bíblia da marca", fr: "Bible de marque", es: "Biblia de marca", de: "Marken-Bibel", nl: "Merkbijbel" },
  "Prodotto":      { en: "Product", pt: "Produto", "pt-BR": "Produto", fr: "Produit", es: "Producto", de: "Produkt", nl: "Product" },
  "Competitor":    { en: "Competitors", pt: "Concorrentes", "pt-BR": "Concorrentes", fr: "Concurrents", es: "Competencia", de: "Wettbewerber", nl: "Concurrenten" },
  "Strategia":     { en: "Strategy", pt: "Estratégia", "pt-BR": "Estratégia", fr: "Stratégie", es: "Estrategia", de: "Strategie", nl: "Strategie" },
  "Base Dati":     { en: "Data", pt: "Base de dados", "pt-BR": "Base de dados", fr: "Données", es: "Datos", de: "Datenbasis", nl: "Databasis" },

  "Task":          { en: "Tasks", pt: "Tarefas", "pt-BR": "Tarefas", fr: "Tâches", es: "Tareas", de: "Aufgaben", nl: "Taken" },
  "Lavagna":       { en: "Board", pt: "Quadro", "pt-BR": "Quadro", fr: "Tableau", es: "Pizarra", de: "Board", nl: "Bord" },
  "Approvazioni":  { en: "Approvals", pt: "Aprovações", "pt-BR": "Aprovações", fr: "Validations", es: "Aprobaciones", de: "Freigaben", nl: "Goedkeuringen" },
  "Agenti":        { en: "Agents", pt: "Agentes", "pt-BR": "Agentes", fr: "Agents", es: "Agentes", de: "Agenten", nl: "Agents" },
  "Esecuzioni":    { en: "Runs", pt: "Execuções", "pt-BR": "Execuções", fr: "Exécutions", es: "Ejecuciones", de: "Ausführungen", nl: "Uitvoeringen" },
  "Piani":         { en: "Plans", pt: "Planos", "pt-BR": "Planos", fr: "Plans", es: "Planes", de: "Pläne", nl: "Plannen" },
  "Invita":        { en: "Invite", pt: "Convidar", "pt-BR": "Convidar", fr: "Inviter", es: "Invitar", de: "Einladen", nl: "Uitnodigen" },
  "Integrazioni":  { en: "Integrations", pt: "Integrações", "pt-BR": "Integrações", fr: "Intégrations", es: "Integraciones", de: "Integrationen", nl: "Integraties" },

  // ── Etichette e stati ─────────────────────────────────────────────────────
  "NUOVO":    { en: "NEW", pt: "NOVO", "pt-BR": "NOVO", fr: "NOUVEAU", es: "NUEVO", de: "NEU", nl: "NIEUW" },
  "A PARTE":  { en: "STANDALONE", pt: "À PARTE", "pt-BR": "À PARTE", fr: "À PART", es: "APARTE", de: "SEPARAT", nl: "APART" },
  "in uso":   { en: "in use", pt: "em uso", "pt-BR": "em uso", fr: "en cours", es: "en uso", de: "aktiv", nl: "in gebruik" },

  // ── Studio ────────────────────────────────────────────────────────────────
  "Le tue ads":        { en: "Your ads", pt: "As tuas ads", "pt-BR": "Suas ads", fr: "Tes pubs", es: "Tus anuncios", de: "Deine Ads", nl: "Jouw ads" },
  "Statiche":          { en: "Statics", pt: "Estáticas", "pt-BR": "Estáticas", fr: "Statiques", es: "Estáticas", de: "Statics", nl: "Statics" },
  "Libreria":          { en: "Library", pt: "Biblioteca", "pt-BR": "Biblioteca", fr: "Bibliothèque", es: "Biblioteca", de: "Bibliothek", nl: "Bibliotheek" },
  "le tue ads, pronte": { en: "your ads, ready", pt: "os teus anúncios, prontos", "pt-BR": "seus anúncios, prontos", fr: "vos pubs, prêtes", es: "tus anuncios, listos", de: "deine Ads, fertig", nl: "je ads, klaar" },
  "fabbrica creativa": { en: "creative factory", pt: "fábrica criativa", "pt-BR": "fábrica criativa", fr: "fabrique créative", es: "fábrica creativa", de: "Kreativfabrik", nl: "creatieve fabriek" },
  "← Torna a wizzadd.ai":  { en: "← Back to wizzadd.ai", pt: "← Voltar ao wizzadd.ai", "pt-BR": "← Voltar ao wizzadd.ai", fr: "← Retour à wizzadd.ai", es: "← Volver a wizzadd.ai", de: "← Zurück zu wizzadd.ai", nl: "← Terug naar wizzadd.ai" },
  "Torna a wizzadd.ai":  { en: "Back to wizzadd.ai", pt: "Voltar ao wizzadd.ai", "pt-BR": "Voltar ao wizzadd.ai", fr: "Retour à wizzadd.ai", es: "Volver a wizzadd.ai", de: "Zurück zu wizzadd.ai", nl: "Terug naar wizzadd.ai" },

  // ── Superadmin ────────────────────────────────────────────────────────────
  "Tenant":    { en: "Tenants", pt: "Clientes", "pt-BR": "Clientes", fr: "Clients", es: "Clientes", de: "Mandanten", nl: "Klanten" },
  "Problemi":  { en: "Issues", pt: "Problemas", "pt-BR": "Problemas", fr: "Problèmes", es: "Problemas", de: "Probleme", nl: "Problemen" },
  "Registro":  { en: "Log", pt: "Registo", "pt-BR": "Registro", fr: "Journal", es: "Registro", de: "Protokoll", nl: "Logboek" },
  "Pagamenti": { en: "Payments", pt: "Pagamentos", "pt-BR": "Pagamentos", fr: "Paiements", es: "Pagos", de: "Zahlungen", nl: "Betalingen" },
  "Crediti":   { en: "Credits", pt: "Créditos", "pt-BR": "Créditos", fr: "Crédits", es: "Créditos", de: "Guthaben", nl: "Tegoed" },
  "Crescita":  { en: "Growth", pt: "Crescimento", "pt-BR": "Crescimento", fr: "Croissance", es: "Crecimiento", de: "Wachstum", nl: "Groei" },
  "Mercato":   { en: "Market", pt: "Mercado", "pt-BR": "Mercado", fr: "Marché", es: "Mercado", de: "Markt", nl: "Markt" },
  "Superadmin": {},

  // ── Barra in alto e azioni comuni ─────────────────────────────────────────
  "Impostazioni": { en: "Settings", pt: "Definições", "pt-BR": "Configurações", fr: "Paramètres", es: "Ajustes", de: "Einstellungen", nl: "Instellingen" },
  "Salva":        { en: "Save", pt: "Guardar", "pt-BR": "Salvar", fr: "Enregistrer", es: "Guardar", de: "Speichern", nl: "Opslaan" },
  "Annulla":      { en: "Cancel", pt: "Cancelar", "pt-BR": "Cancelar", fr: "Annuler", es: "Cancelar", de: "Abbrechen", nl: "Annuleren" },
  "Elimina":      { en: "Delete", pt: "Eliminar", "pt-BR": "Excluir", fr: "Supprimer", es: "Eliminar", de: "Löschen", nl: "Verwijderen" },
  "Chiudi":       { en: "Close", pt: "Fechar", "pt-BR": "Fechar", fr: "Fermer", es: "Cerrar", de: "Schließen", nl: "Sluiten" },
  "Esci":         { en: "Sign out", pt: "Sair", "pt-BR": "Sair", fr: "Se déconnecter", es: "Salir", de: "Abmelden", nl: "Uitloggen" },
  "Cambia brand": { en: "Switch brand", pt: "Mudar de marca", "pt-BR": "Trocar de marca", fr: "Changer de marque", es: "Cambiar de marca", de: "Marke wechseln", nl: "Merk wisselen" },

  // ── Barra in alto: notifiche e account ────────────────────────────────────
  "Notifiche":   { en: "Notifications", pt: "Notificações", "pt-BR": "Notificações", fr: "Notifications", es: "Notificaciones", de: "Benachrichtigungen", nl: "Meldingen" },
  "/ NOTIFICHE": { en: "/ NOTIFICATIONS", pt: "/ NOTIFICAÇÕES", "pt-BR": "/ NOTIFICAÇÕES", fr: "/ NOTIFICATIONS", es: "/ NOTIFICACIONES", de: "/ BENACHRICHTIGUNGEN", nl: "/ MELDINGEN" },
  "Tutto in ordine. Niente in attesa di te.": { en: "All clear. Nothing waiting on you.", pt: "Está tudo em ordem. Nada à tua espera.", "pt-BR": "Tudo em ordem. Nada esperando por você.", fr: "Tout est en ordre. Rien ne t'attend.", es: "Todo en orden. Nada pendiente de ti.", de: "Alles erledigt. Nichts wartet auf dich.", nl: "Alles in orde. Niets wacht op jou." },
  "Da approvare · Bibbia": { en: "To approve · Brand bible", pt: "Para aprovar · Bíblia", "pt-BR": "Para aprovar · Bíblia", fr: "À valider · Bible", es: "Por aprobar · Biblia", de: "Freizugeben · Bibel", nl: "Goed te keuren · Bijbel" },
  "Da rivedere · Task":    { en: "To review · Tasks", pt: "Para rever · Tarefas", "pt-BR": "Para revisar · Tarefas", fr: "À relire · Tâches", es: "Por revisar · Tareas", de: "Zu prüfen · Aufgaben", nl: "Te bekijken · Taken" },
  "Bloccati":              { en: "Blocked", pt: "Bloqueados", "pt-BR": "Bloqueados", fr: "Bloqués", es: "Bloqueados", de: "Blockiert", nl: "Geblokkeerd" },
  "Errori recenti":        { en: "Recent errors", pt: "Erros recentes", "pt-BR": "Erros recentes", fr: "Erreurs récentes", es: "Errores recientes", de: "Letzte Fehler", nl: "Recente fouten" },
  "Accetta":  { en: "Accept", pt: "Aceitar", "pt-BR": "Aceitar", fr: "Accepter", es: "Aceptar", de: "Annehmen", nl: "Accepteren" },
  "Scarta":   { en: "Discard", pt: "Descartar", "pt-BR": "Descartar", fr: "Rejeter", es: "Descartar", de: "Verwerfen", nl: "Verwerpen" },
  "Applico…": { en: "Applying…", pt: "A aplicar…", "pt-BR": "Aplicando…", fr: "Application…", es: "Aplicando…", de: "Wird angewendet…", nl: "Toepassen…" },
  "Guarda":   { en: "View", pt: "Ver", "pt-BR": "Ver", fr: "Voir", es: "Ver", de: "Ansehen", nl: "Bekijken" },
  "Apri":     { en: "Open", pt: "Abrir", "pt-BR": "Abrir", fr: "Ouvrir", es: "Abrir", de: "Öffnen", nl: "Openen" },
  "Apri il centro approvazioni →": { en: "Open the approvals centre →", pt: "Abrir o centro de aprovações →", "pt-BR": "Abrir a central de aprovações →", fr: "Ouvrir le centre de validation →", es: "Abrir el centro de aprobaciones →", de: "Freigabezentrum öffnen →", nl: "Open het goedkeuringscentrum →" },
  "Un agente ha finito un lavoro": { en: "An agent finished a job", pt: "Um agente terminou um trabalho", "pt-BR": "Um agente terminou um trabalho", fr: "Un agent a terminé un travail", es: "Un agente terminó un trabajo", de: "Ein Agent hat eine Arbeit beendet", nl: "Een agent heeft werk afgerond" },
  "vuole scrivere in": { en: "wants to write in", pt: "quer escrever em", "pt-BR": "quer escrever em", fr: "veut écrire dans", es: "quiere escribir en", de: "will schreiben in", nl: "wil schrijven in" },
  "Task pronto da rivedere": { en: "Task ready for review", pt: "Task pronta para rever", "pt-BR": "Task pronta para revisar", fr: "Tâche prête à relire", es: "Tarea lista para revisar", de: "Task bereit zur Durchsicht", nl: "Taak klaar voor review" },
  "si è fermato": { en: "stopped", pt: "parou", "pt-BR": "parou", fr: "s'est arrêté", es: "se detuvo", de: "hat angehalten", nl: "is gestopt" },
  "Errore non registrato": { en: "Error not recorded", pt: "Erro não registado", "pt-BR": "Erro não registrado", fr: "Erreur non enregistrée", es: "Error no registrado", de: "Fehler nicht erfasst", nl: "Fout niet vastgelegd" },
  "Approvato e scritto": { en: "Approved and written", pt: "Aprovado e escrito", "pt-BR": "Aprovado e escrito", fr: "Approuvé et écrit", es: "Aprobado y escrito", de: "Genehmigt und geschrieben", nl: "Goedgekeurd en geschreven" },
  "Proposta scartata": { en: "Proposal discarded", pt: "Proposta rejeitada", "pt-BR": "Proposta descartada", fr: "Proposition écartée", es: "Propuesta descartada", de: "Vorschlag verworfen", nl: "Voorstel afgewezen" },
  "Il contenuto è stato scritto nella Bibbia.": { en: "The content has been written to the Bible.", pt: "O conteúdo foi escrito na Bíblia.", "pt-BR": "O conteúdo foi escrito na Bíblia.", fr: "Le contenu a été écrit dans la Bible.", es: "El contenido se escribió en la Biblia.", de: "Der Inhalt wurde in die Bibel geschrieben.", nl: "De inhoud is in de Bijbel geschreven." },
  "Nessuna modifica applicata.": { en: "No changes applied.", pt: "Nenhuma alteração aplicada.", "pt-BR": "Nenhuma alteração aplicada.", fr: "Aucune modification appliquée.", es: "Ningún cambio aplicado.", de: "Keine Änderung angewendet.", nl: "Geen wijzigingen toegepast." },
  "Apri per leggere tutto il contenuto →": { en: "Open to read the full content →", pt: "Abrir para ler todo o conteúdo →", "pt-BR": "Abrir para ler todo o conteúdo →", fr: "Ouvrir pour lire tout le contenu →", es: "Abrir para leer todo el contenido →", de: "Öffnen, um den ganzen Inhalt zu lesen →", nl: "Openen om de hele inhoud te lezen →" },
  "Account":  { en: "Account", pt: "Conta", "pt-BR": "Conta", fr: "Compte", es: "Cuenta", de: "Konto", nl: "Account" },
  "Attivo":   { en: "Active", pt: "Ativo", "pt-BR": "Ativo", fr: "Actif", es: "Activo", de: "Aktiv", nl: "Actief" },
  "Nuovo brand": { en: "New brand", pt: "Nova marca", "pt-BR": "Nova marca", fr: "Nouvelle marque", es: "Nueva marca", de: "Neue Marke", nl: "Nieuw merk" },
  "presto":   { en: "soon", pt: "em breve", "pt-BR": "em breve", fr: "bientôt", es: "pronto", de: "bald", nl: "binnenkort" },
  "ospite":   { en: "guest", pt: "convidado", "pt-BR": "convidado", fr: "invité", es: "invitado", de: "Gast", nl: "gast" },
  "sessione assente": { en: "no session", pt: "sem sessão", "pt-BR": "sem sessão", fr: "aucune session", es: "sin sesión", de: "keine Sitzung", nl: "geen sessie" },
  "Integrazioni e chiavi": { en: "Integrations & keys", pt: "Integrações e chaves", "pt-BR": "Integrações e chaves", fr: "Intégrations & clés", es: "Integraciones y claves", de: "Integrationen & Schlüssel", nl: "Integraties & sleutels" },
  "Consumi ed esecuzioni": { en: "Usage & runs", pt: "Consumos e execuções", "pt-BR": "Consumo e execuções", fr: "Consommation & exécutions", es: "Consumo y ejecuciones", de: "Verbrauch & Ausführungen", nl: "Verbruik & uitvoeringen" },
  "Plancia superadmin": { en: "Superadmin console", pt: "Painel de superadmin", "pt-BR": "Painel de superadmin", fr: "Console superadmin", es: "Consola de superadmin", de: "Superadmin-Konsole", nl: "Superadmin-console" },
  "Accedi":   { en: "Sign in", pt: "Entrar", "pt-BR": "Entrar", fr: "Se connecter", es: "Entrar", de: "Anmelden", nl: "Inloggen" },
  "Navigazione principale": { en: "Main navigation", pt: "Navegação principal", "pt-BR": "Navegação principal", fr: "Navigation principale", es: "Navegación principal", de: "Hauptnavigation", nl: "Hoofdnavigatie" },
  "Navigazione Studio":     { en: "Studio navigation", pt: "Navegação do Studio", "pt-BR": "Navegação do Studio", fr: "Navigation Studio", es: "Navegación del Studio", de: "Studio-Navigation", nl: "Studio-navigatie" },
  "Navigazione superadmin": { en: "Superadmin navigation", pt: "Navegação de superadmin", "pt-BR": "Navegação de superadmin", fr: "Navigation superadmin", es: "Navegación de superadmin", de: "Superadmin-Navigation", nl: "Superadmin-navigatie" },
  "Apri navigazione":  { en: "Open navigation", pt: "Abrir navegação", "pt-BR": "Abrir navegação", fr: "Ouvrir la navigation", es: "Abrir navegación", de: "Navigation öffnen", nl: "Navigatie openen" },
  "Chiudi navigazione": { en: "Close navigation", pt: "Fechar navegação", "pt-BR": "Fechar navegação", fr: "Fermer la navigation", es: "Cerrar navegación", de: "Navigation schließen", nl: "Navigatie sluiten" },

  // ── L'impostazione stessa ─────────────────────────────────────────────────
  "Lingua dell'interfaccia": { en: "Interface language", pt: "Idioma da interface", "pt-BR": "Idioma da interface", fr: "Langue de l'interface", es: "Idioma de la interfaz", de: "Sprache der Oberfläche", nl: "Taal van de interface" },
  "Lingua dei contenuti":    { en: "Content language", pt: "Idioma dos conteúdos", "pt-BR": "Idioma dos conteúdos", fr: "Langue des contenus", es: "Idioma de los contenidos", de: "Sprache der Inhalte", nl: "Taal van de content" },
};

import { VOCI_ACCOUNT } from "./voci-account";
import { VOCI_STUDIO } from "./voci-studio";
import { VOCI_CATALOGO } from "./voci-catalogo";

// I cataloghi si fondono qui, per area: un file unico da tremila righe non lo
// rilegge nessuno. Una chiave doppia fra cataloghi vince l'ultima — quindi
// ogni stringa vive in UN catalogo solo.
const TUTTE = { ...VOCI, ...VOCI_ACCOUNT, ...VOCI_STUDIO, ...VOCI_CATALOGO };

/** Il dizionario piatto di una lingua: solo le voci che esistono davvero. */
export function dizionario(id: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [it, riga] of Object.entries(TUTTE)) {
    const v = riga[id];
    if (v) out[it] = v;
  }
  return out;
}

/** Quante voci sono tradotte e quante no: la copertura si dichiara. */
export function copertura(id: string): { tradotte: number; totale: number } {
  const totale = Object.keys(TUTTE).length;
  return { tradotte: Object.keys(dizionario(id)).length, totale };
}
