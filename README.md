# Fireflies Storage Cleaner

Userscript para apagar as reuniões do Fireflies que contam para o seu armazenamento, ou seja, as que você hospeda ou organiza. Reuniões só compartilhadas com você ficam de fora.

## Instalar

Instale o Tampermonkey e abra o arquivo `fireflies-storage-cleaner.user.js` pelo link raw deste repositório. O script tem `@updateURL` e `@downloadURL` apontando para o raw, então atualiza sozinho.

## Usar

1. Abra o Fireflies e clique no botão Apagar minhas reuniões.
2. Na primeira vez, cole sua API key do Fireflies, em Settings, Developer settings. Ela fica salva só no Tampermonkey.
3. Confira a contagem e a lista no console. Só apaga depois de confirmar e digitar APAGAR.
4. A exclusão respeita o limite da API de 10 por minuto.
