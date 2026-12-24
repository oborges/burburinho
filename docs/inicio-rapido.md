# Início rápido

*In English: [Fast start](fast-start.md)*

Do zero a um quiz no celular das pessoas: um servidor pequeno, cerca de 15 minutos.

1. [Criar o servidor](#1-criar-o-servidor) na [AWS](#aws), no [Azure](#azure), no [Google Cloud](#google-cloud) ou na [IBM Cloud](#ibm-cloud)
2. [Instalar o Burburinho](#2-instalar-o-burburinho): igual em todas as nuvens
3. [Fazer o primeiro quiz](#3-fazer-o-primeiro-quiz)
4. [Cuidar do servidor](#4-cuidar-do-servidor): backup, atualização, exclusão

**Só quer experimentar?** No seu computador, com Docker, siga o [INSTALL.md](../INSTALL.md) (em inglês). Não precisa de nuvem.

## Antes de começar

- Você precisa de uma conta na nuvem com pagamento ativado. **O servidor e o endereço fixo custam dinheiro enquanto existirem**, mesmo sem ninguém usando. Cada seção abaixo termina com o comando que apaga tudo.
- Use um servidor virtual, como neste guia. Serviços que rodam contêineres sem disco permanente (Cloud Run, App Runner, Container Apps, Code Engine) perdem as apresentações e as respostas quando reiniciam.
- Use um servidor só. As sessões ao vivo ficam na memória dele, e duas cópias dividiriam a sala.
- 2 GB de memória bastam para montar e rodar. Ainda não medimos quantas pessoas um servidor aguenta ao mesmo tempo: faça um ensaio antes de um evento grande.

Digite os comandos no terminal que existe dentro do site de cada nuvem, já com a sua conta aberta, ou no seu próprio terminal, com a ferramenta daquela nuvem instalada. Os passos da IBM Cloud vêm de uma instalação real. Os comandos de AWS, Azure e Google Cloud foram escritos a partir da documentação oficial e não foram executados por nós. Se algum falhar, [avise aqui](https://github.com/oborges/burburinho/issues).

## 1. Criar o servidor

Todas as seções criam a mesma coisa: Ubuntu 24.04 com 2 GB de memória ou mais, um endereço público fixo e as portas 80 e 443 abertas. Escolha uma.

### AWS

Usa o Lightsail, o servidor mais simples da AWS. Abra o **CloudShell** no console da AWS.

Escolha a região e confira se o plano e o sistema existem nela. São Paulo é `sa-east-1`:

```bash
export AWS_REGION=us-east-1
aws lightsail get-bundles --query "bundles[?isActive && ramSizeInGb==\`2.0\`].[bundleId,price,ramSizeInGb]" --output table
aws lightsail get-blueprints --query "blueprints[?isActive && contains(blueprintId,'ubuntu')].[blueprintId,name,version]" --output table
```

Se as listas mostrarem outros nomes para 2 GB com Linux e para o Ubuntu 24.04, troque abaixo. Não escolha um plano com `ipv6` no nome: celulares em muitas redes não conseguiriam abrir.

```bash
aws lightsail create-instances --instance-names burburinho --availability-zone ${AWS_REGION}a --bundle-id small_3_0 --blueprint-id ubuntu_24_04
```

Espere um minuto. Depois, dê um endereço fixo ao servidor e abra as portas. O SSH fica aberto só para o botão do console da AWS.

```bash
aws lightsail allocate-static-ip --static-ip-name burburinho-ip
aws lightsail attach-static-ip --static-ip-name burburinho-ip --instance-name burburinho
aws lightsail put-instance-public-ports --instance-name burburinho --port-infos '[{"fromPort":22,"toPort":22,"protocol":"tcp","cidrListAliases":["lightsail-connect"]},{"fromPort":80,"toPort":80,"protocol":"tcp","cidrs":["0.0.0.0/0"]},{"fromPort":443,"toPort":443,"protocol":"tcp","cidrs":["0.0.0.0/0"]}]'
```

**Entre no servidor:** no console do Lightsail, abra a instância `burburinho` e escolha **Connect using SSH**. Siga para o [passo 2](#2-instalar-o-burburinho).

<details><summary>Apagar tudo</summary>

Isto também apaga as apresentações e as respostas.

```bash
aws lightsail delete-instance --instance-name burburinho
aws lightsail release-static-ip --static-ip-name burburinho-ip
```
</details>

### Azure

Abra o **Cloud Shell** (Bash) no portal do Azure. Se ele perguntar sobre armazenamento, escolha montar um: a chave que abre o servidor fica guardada ali. Para usar São Paulo, troque `eastus` por `brazilsouth`.

```bash
az group create --name burburinho --location eastus
az vm create --resource-group burburinho --name burburinho --image Canonical:ubuntu-24_04-lts:server:latest --size Standard_B2ls_v2 --public-ip-sku Standard --admin-username azureuser --generate-ssh-keys
az vm open-port --resource-group burburinho --name burburinho --port 80,443 --priority 1010
```

Se a imagem não for encontrada, `az vm image list --publisher Canonical --offer ubuntu-24_04-lts --all --output table` mostra os nomes atuais. Se o tamanho não estiver disponível, tente outra região ou outro tamanho com 2 GB ou mais.

**Entre no servidor:**

```bash
ssh azureuser@$(az vm show --resource-group burburinho --name burburinho --show-details --query publicIps --output tsv)
```

O Azure abre o SSH para qualquer endereço, só com a chave. Para limitar, altere a regra de SSH em **Rede**, no portal. Siga para o [passo 2](#2-instalar-o-burburinho).

<details><summary>Apagar tudo</summary>

Isto também apaga as apresentações e as respostas.

```bash
az group delete --name burburinho
```
</details>

### Google Cloud

Abra o **Cloud Shell** no console, em um projeto com pagamento ativado. Para usar São Paulo, troque a zona por `southamerica-east1-a`.

```bash
ZONE=us-central1-a; REGION=${ZONE%-*}
gcloud services enable compute.googleapis.com
gcloud compute addresses create burburinho-ip --region=$REGION
gcloud compute instances create burburinho --zone=$ZONE --machine-type=e2-small --image-family=ubuntu-2404-lts-amd64 --image-project=ubuntu-os-cloud --boot-disk-size=20GB --address=burburinho-ip --tags=burburinho
gcloud compute firewall-rules create burburinho-web --allow=tcp:80,tcp:443 --target-tags=burburinho
```

**Entre no servidor:**

```bash
gcloud compute ssh burburinho --zone=$ZONE
```

Se não conectar, falta na sua rede uma regra para SSH (porta 22): crie uma em **Rede VPC, Firewall**. Siga para o [passo 2](#2-instalar-o-burburinho).

<details><summary>Apagar tudo</summary>

Isto também apaga as apresentações e as respostas. Use a mesma zona de antes.

```bash
ZONE=us-central1-a; REGION=${ZONE%-*}
gcloud compute instances delete burburinho --zone=$ZONE
gcloud compute addresses delete burburinho-ip --region=$REGION
gcloud compute firewall-rules delete burburinho-web
```
</details>

### IBM Cloud

Use o seu próprio terminal, com a [ferramenta da IBM Cloud](https://cloud.ibm.com/docs/cli) e o `jq`. A IBM anunciou o fim do Cloud Shell dela para 31 de março de 2027; até lá ele também serve. Nele, pule as duas primeiras linhas. Para usar São Paulo, troque `us-south` por `br-sao`.

```bash
ibmcloud plugin install vpc-infrastructure
ibmcloud login
ibmcloud target -r us-south -g Default
```

Uma chave para entrar no servidor, e o nome atual da imagem do Ubuntu:

```bash
[ -f ~/.ssh/burburinho ] || ssh-keygen -t rsa -b 4096 -N "" -f ~/.ssh/burburinho
ibmcloud is key-create burburinho-key @$HOME/.ssh/burburinho.pub
ibmcloud is images --visibility public | grep 'ubuntu-24-04.*amd64' | grep available
```

Escreva na primeira linha o nome da imagem que apareceu na lista. Em São Paulo, a zona é `br-sao-1`. Depois, rode o resto:

```bash
IMAGE=ibm-ubuntu-24-04-5-minimal-amd64-4
ZONE=us-south-1
MY_IP=$(curl -4s https://checkip.amazonaws.com)
VPC=$(ibmcloud is vpc-create burburinho-vpc --output json | jq -r .id)
SUBNET=$(ibmcloud is subnet-create burburinho-subnet $VPC --zone $ZONE --ipv4-address-count 16 --output json | jq -r .id)
SG=$(ibmcloud is security-group-create burburinho-sg $VPC --output json | jq -r .id)
ibmcloud is security-group-rule-add $SG outbound any --remote 0.0.0.0/0
ibmcloud is security-group-rule-add $SG inbound tcp --port-min 80 --port-max 80 --remote 0.0.0.0/0
ibmcloud is security-group-rule-add $SG inbound tcp --port-min 443 --port-max 443 --remote 0.0.0.0/0
ibmcloud is security-group-rule-add $SG inbound tcp --port-min 22 --port-max 22 --remote $MY_IP
VNI=$(ibmcloud is instance-create burburinho-server $VPC $ZONE nxf-1x2 $SUBNET --image $IMAGE --keys burburinho-key --sgs $SG --output json | jq -r .primary_network_attachment.virtual_network_interface.id)
IP=$(ibmcloud is floating-ip-reserve burburinho-ip --vni $VNI --output json | jq -r .address)
echo "O servidor está em $IP"
```

Se o tamanho não estiver disponível, `ibmcloud is instance-profiles` lista os outros: escolha um com 2 GB ou mais.

**Entre no servidor**, depois de um minuto. O SSH fica aberto só para o endereço que você está usando agora.

```bash
ssh -i ~/.ssh/burburinho ubuntu@$IP
```

<details><summary>Apagar tudo</summary>

Isto também apaga as apresentações e as respostas. Espere o servidor sumir antes de rodar as linhas seguintes.

```bash
ibmcloud is instance-delete burburinho-server
ibmcloud is floating-ip-release burburinho-ip
ibmcloud is subnet-delete burburinho-subnet
ibmcloud is security-group-delete burburinho-sg
ibmcloud is vpc-delete burburinho-vpc
ibmcloud is key-delete burburinho-key
```
</details>

## 2. Instalar o Burburinho

Igual em todas as nuvens. Rode estes comandos **dentro do servidor**.

**Instale o necessário e baixe o código:**

```bash
cloud-init status --wait
sudo apt-get update && sudo apt-get install -y git docker.io docker-compose-v2 docker-buildx caddy
git clone https://github.com/oborges/burburinho.git && cd burburinho
```

**Escolha o endereço que as pessoas vão abrir.** Sem domínio próprio, isto cria um gratuito a partir do IP do servidor, pelo serviço público [sslip.io](https://sslip.io):

```bash
SITE=burburinho.$(curl -4s https://checkip.amazonaws.com | tr . -).sslip.io
```

Com domínio próprio, primeiro aponte um registro A para o IP do servidor, e depois:

```bash
SITE=quiz.example.org
```

**Crie a senha e inicie.** Cole o bloco inteiro:

```bash
[ -e .env ] || (umask 077; cat > .env <<END
BURBURINHO_ADMIN_PASSWORD=$(openssl rand -hex 16)
BURBURINHO_SECRET=$(openssl rand -hex 32)
PUBLIC_URL=https://$SITE
BURBURINHO_PORT=127.0.0.1:3000
TRUSTED_PROXIES=1
END
)
printf '%s {\n\tencode\n\treverse_proxy 127.0.0.1:3000\n}\n' "$SITE" | sudo tee /etc/caddy/Caddyfile
sudo docker compose up -d
sudo systemctl reload caddy
```

A primeira vez leva alguns minutos. O Caddy obtém o certificado HTTPS sozinho. Depois, veja o seu endereço e a sua senha:

```bash
echo "https://$SITE/app"; grep ADMIN_PASSWORD .env
```

Guarde a senha em um gerenciador de senhas. Quem tiver a senha pode ver e alterar todas as apresentações e respostas.

**Não abriu?**

| O que aparece | O que conferir |
|---|---|
| Nada carrega | As portas 80 e 443 estão abertas, e `sudo docker compose ps` mostra "healthy" |
| Aviso de certificado | Espere um minuto. Com domínio próprio, o registro A precisa mostrar o IP deste servidor. `sudo journalctl -u caddy -n 30` diz o motivo |
| Erro 502 | O Burburinho ainda está iniciando, ou parou: `sudo docker compose logs --tail 30` |

## 3. Fazer o primeiro quiz

São três telas: **você** usa o painel do apresentador, **a sala** vê o telão, e **as pessoas** respondem no celular.

![O editor com uma pergunta de quiz, as respostas e os temas](images/editor-pt.png)

**Preparar**

1. Abra `https://seu-endereco/app` e entre com a senha. Faça isso antes do evento, no computador que vai apresentar.
2. Escolha **Nova apresentação**. Ela já começa com uma pergunta de quiz.
3. Escreva a pergunta e as respostas. O círculo ao lado de uma resposta marca a certa. Os segundos e os pontos ficam à direita.
4. O **+** adiciona slides: mais perguntas, placar, nuvem de palavras, enquete e outros. Não precisa salvar, isso acontece sozinho.
5. Escolha as cores em **Tema, todos os slides**. A **Prévia no celular** mostra o que as pessoas vão ver.

**Apresentar**

1. Escolha **Apresentar** e depois **Abrir telão**. Coloque essa janela na tela grande, em tela cheia. Deixe a janela do apresentador só para você: ela mostra suas anotações.
2. As pessoas leem o QR Code, ou abrem o endereço e digitam os 8 números. Sem conta e sem aplicativo. Antes do quiz, escolhem um nome e uma figura para o placar.
3. **Começar pelo slide 1** dá a partida. No quiz, a mesma tecla avança passo a passo: abre a pergunta, revela a resposta, vai para o próximo slide.
4. As pessoas respondem com um toque. **Não dá para trocar depois**, e quem acerta mais rápido ganha mais pontos.
5. **Encerrar sessão** termina.

| Tecla | O que faz |
|---|---|
| `Espaço` ou `→` | Avançar: próximo slide, abrir a pergunta, revelar a resposta |
| `←` | Voltar |
| `J` | Mostrar ou ocultar o código grande |
| `H` | Ocultar ou mostrar resultados |
| `C` | Encerrar ou reabrir as respostas |
| `?` | Todos os atalhos |

![O telão com o resultado de um quiz](images/projector-pt.png)

**Depois**, os resultados de cada sessão ficam na própria apresentação, com **Baixar CSV** para abrir em uma planilha.

**Bom saber**

- O idioma segue o navegador de cada pessoa, português ou inglês. Para escolher, acrescente `?lang=pt` ou `?lang=en` ao endereço.
- Os nomes e as respostas das pessoas ficam guardados no seu servidor até você apagar. Avise as pessoas quando isso for importante.
- Ensaie uma vez com um celular na rede móvel, não só no Wi-Fi da sala.

## 4. Cuidar do servidor

Dentro do servidor, na pasta `burburinho`. Faça os dois quando ninguém estiver apresentando.

**Backup.** O servidor para por alguns segundos:

```bash
mkdir -p ~/burburinho-backups && chmod 700 ~/burburinho-backups
sudo docker compose stop
sudo docker run --rm --user 1000:1000 -v burburinho_data:/app/data localhost/burburinho tar -czf - -C /app/data . > ~/burburinho-backups/burburinho-$(date +%F-%H%M).tgz
sudo docker compose start
```

Copie o arquivo para outro computador: um backup no mesmo servidor se perde junto com ele. Para restaurar, veja o [INSTALL.md](../INSTALL.md#restore).

**Atualizar.** Faça o backup primeiro, depois:

```bash
git pull && sudo docker compose up -d
```

**Atualizações do sistema:** o Ubuntu instala sozinho as de segurança. De vez em quando, reinicie com `sudo reboot`; o Burburinho volta sozinho.

Todo o resto, como usar outras pastas, uma imagem pronta ou rodar sem contêiner, está no [INSTALL.md](../INSTALL.md), em inglês.
