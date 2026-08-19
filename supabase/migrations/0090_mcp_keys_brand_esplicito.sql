-- La chiave MCP è l'unica identità di una richiesta da Claude Desktop: il
-- brand deve arrivare ESPLICITO da chi la crea. Il default 'onyx' era una
-- mina: qualunque percorso futuro che dimenticasse il campo avrebbe creato
-- una chiave che legge i dati di onyx — lo stesso buco della colonna brand
-- mancante negli insert delle varianti. NOT NULL resta: una chiave senza
-- brand non è «una chiave che vede tutto», è una chiave rotta.
--
-- Rollback: alter table mcp_keys alter column brand set default 'onyx';
alter table mcp_keys alter column brand drop default;
