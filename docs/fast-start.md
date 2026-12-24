# Fast start

*Em português: [Início rápido](inicio-rapido.md)*

From nothing to a quiz on people's phones: one small server, about 15 minutes.

1. [Create the server](#1-create-the-server) on [AWS](#aws), [Azure](#azure), [Google Cloud](#google-cloud) or [IBM Cloud](#ibm-cloud)
2. [Install Burburinho](#2-install-burburinho): the same on every cloud
3. [Run your first quiz](#3-run-your-first-quiz)
4. [Look after it](#4-look-after-it): backup, update, delete

**Only want to try it?** On your own computer, with Docker, follow [INSTALL.md](../INSTALL.md). No cloud needed.

## Before you start

- You need a cloud account with billing on. **The server and its fixed address cost money for as long as they exist**, also when nobody is using them. Each section below ends with the command that deletes them.
- Use a virtual server, as here. Services that run containers without a permanent disk (Cloud Run, App Runner, Container Apps, Code Engine) lose the presentations and answers when they restart.
- Run one server only. Live sessions are in its memory, so two copies would split the room.
- 2 GB of memory is enough to build and run it. How many people one server can take at the same time has not been measured: rehearse before a large event.

The commands go in the terminal inside each cloud's website, which is already signed in, or in your own terminal with that cloud's tool installed. The IBM Cloud steps come from a real installation. The AWS, Azure and Google Cloud commands were written from their official documentation and have not been run by us; if one fails, please [open an issue](https://github.com/oborges/burburinho/issues).

## 1. Create the server

Every section makes the same thing: Ubuntu 24.04 with 2 GB of memory or more, a fixed public address, and ports 80 and 443 open. Pick one.

### AWS

Uses Lightsail, the simplest server on AWS. Open **CloudShell** in the AWS console.

Choose the region, and check that the plan and the system exist there:

```bash
export AWS_REGION=us-east-1
aws lightsail get-bundles --query "bundles[?isActive && ramSizeInGb==\`2.0\`].[bundleId,price,ramSizeInGb]" --output table
aws lightsail get-blueprints --query "blueprints[?isActive && contains(blueprintId,'ubuntu')].[blueprintId,name,version]" --output table
```

If the lists show other names for 2 GB with Linux and for Ubuntu 24.04, change them here. Do not take a plan with `ipv6` in its name: phones on many networks could not reach it.

```bash
aws lightsail create-instances --instance-names burburinho --availability-zone ${AWS_REGION}a --bundle-id small_3_0 --blueprint-id ubuntu_24_04
```

Wait a minute, then give it a fixed address and open the ports. SSH stays open only for the button in the AWS console.

```bash
aws lightsail allocate-static-ip --static-ip-name burburinho-ip
aws lightsail attach-static-ip --static-ip-name burburinho-ip --instance-name burburinho
aws lightsail put-instance-public-ports --instance-name burburinho --port-infos '[{"fromPort":22,"toPort":22,"protocol":"tcp","cidrListAliases":["lightsail-connect"]},{"fromPort":80,"toPort":80,"protocol":"tcp","cidrs":["0.0.0.0/0"]},{"fromPort":443,"toPort":443,"protocol":"tcp","cidrs":["0.0.0.0/0"]}]'
```

**Enter the server:** in the Lightsail console, open the instance `burburinho` and choose **Connect using SSH**. Go on to [step 2](#2-install-burburinho).

<details><summary>Delete everything</summary>

This also deletes the presentations and answers.

```bash
aws lightsail delete-instance --instance-name burburinho
aws lightsail release-static-ip --static-ip-name burburinho-ip
```
</details>

### Azure

Open **Cloud Shell** (Bash) in the Azure portal. If it asks about storage, choose to mount one: the key that opens the server is saved there.

```bash
az group create --name burburinho --location eastus
az vm create --resource-group burburinho --name burburinho --image Canonical:ubuntu-24_04-lts:server:latest --size Standard_B2ls_v2 --public-ip-sku Standard --admin-username azureuser --generate-ssh-keys
az vm open-port --resource-group burburinho --name burburinho --port 80,443 --priority 1010
```

If the image is not found, `az vm image list --publisher Canonical --offer ubuntu-24_04-lts --all --output table` shows the present names. If the size is not available, try another region or another size with 2 GB or more.

**Enter the server:**

```bash
ssh azureuser@$(az vm show --resource-group burburinho --name burburinho --show-details --query publicIps --output tsv)
```

Azure opens SSH to every address, with the key only. To limit it, change the SSH rule under **Networking** in the portal. Go on to [step 2](#2-install-burburinho).

<details><summary>Delete everything</summary>

This also deletes the presentations and answers.

```bash
az group delete --name burburinho
```
</details>

### Google Cloud

Open **Cloud Shell** in the console, with a project that has billing on.

```bash
ZONE=us-central1-a; REGION=${ZONE%-*}
gcloud services enable compute.googleapis.com
gcloud compute addresses create burburinho-ip --region=$REGION
gcloud compute instances create burburinho --zone=$ZONE --machine-type=e2-small --image-family=ubuntu-2404-lts-amd64 --image-project=ubuntu-os-cloud --boot-disk-size=20GB --address=burburinho-ip --tags=burburinho
gcloud compute firewall-rules create burburinho-web --allow=tcp:80,tcp:443 --target-tags=burburinho
```

**Enter the server:**

```bash
gcloud compute ssh burburinho --zone=$ZONE
```

If it cannot connect, your network has no rule for SSH (port 22): add one under **VPC network, Firewall**. Go on to [step 2](#2-install-burburinho).

<details><summary>Delete everything</summary>

This also deletes the presentations and answers.

```bash
ZONE=us-central1-a; REGION=${ZONE%-*}
gcloud compute instances delete burburinho --zone=$ZONE
gcloud compute addresses delete burburinho-ip --region=$REGION
gcloud compute firewall-rules delete burburinho-web
```
</details>

### IBM Cloud

Use your own terminal, with the [IBM Cloud CLI](https://cloud.ibm.com/docs/cli) and `jq`. IBM has announced the end of its Cloud Shell for 31 March 2027; until then it works too. There, skip the first two lines.

```bash
ibmcloud plugin install vpc-infrastructure
ibmcloud login
ibmcloud target -r us-south -g Default
```

A key to enter the server, and the present name of the Ubuntu image:

```bash
[ -f ~/.ssh/burburinho ] || ssh-keygen -t rsa -b 4096 -N "" -f ~/.ssh/burburinho
ibmcloud is key-create burburinho-key @$HOME/.ssh/burburinho.pub
ibmcloud is images --visibility public | grep 'ubuntu-24-04.*amd64' | grep available
```

Write the image name from that list in the first line, then run the rest:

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
echo "The server is at $IP"
```

If the size is not available, `ibmcloud is instance-profiles` lists the others: take one with 2 GB or more.

**Enter the server**, after a minute. SSH is open only for the address you are using now.

```bash
ssh -i ~/.ssh/burburinho ubuntu@$IP
```

<details><summary>Delete everything</summary>

This also deletes the presentations and answers. Wait until the server is gone before the lines after it.

```bash
ibmcloud is instance-delete burburinho-server
ibmcloud is floating-ip-release burburinho-ip
ibmcloud is subnet-delete burburinho-subnet
ibmcloud is security-group-delete burburinho-sg
ibmcloud is vpc-delete burburinho-vpc
ibmcloud is key-delete burburinho-key
```
</details>

## 2. Install Burburinho

The same on every cloud. Run these **inside the server**.

**Install what it needs, and get the code:**

```bash
cloud-init status --wait
sudo apt-get update && sudo apt-get install -y git docker.io docker-compose-v2 docker-buildx caddy
git clone https://github.com/oborges/burburinho.git && cd burburinho
```

**Choose the address people will open.** Without a domain, this makes a free one from the server's IP address, through the public service [sslip.io](https://sslip.io):

```bash
SITE=burburinho.$(curl -4s https://checkip.amazonaws.com | tr . -).sslip.io
```

With your own domain, first point an A record at the server's IP address, then:

```bash
SITE=quiz.example.org
```

**Create the password and start.** Paste the whole block:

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

The first start takes a few minutes. Caddy gets the HTTPS certificate by itself. Then see your address and your password:

```bash
echo "https://$SITE/app"; grep ADMIN_PASSWORD .env
```

Keep the password in a password manager. Whoever has it can see and change every presentation and every answer.

**It does not open?**

| What you see | What to check |
|---|---|
| Nothing loads | Ports 80 and 443 open, and `sudo docker compose ps` says "healthy" |
| A certificate warning | Wait a minute. With an own domain, the A record must show this server's IP address. `sudo journalctl -u caddy -n 30` says why |
| An error 502 | Burburinho is still starting, or stopped: `sudo docker compose logs --tail 30` |

## 3. Run your first quiz

Three screens: **you** use the presenter view, **the room** sees the projector, and **people** answer on their phones.

![The editor with a quiz question, its answers and the themes](images/editor.png)

**Prepare**

1. Open `https://your-address/app` and sign in with the password. Do it before the event, on the computer you will present with.
2. Choose **New presentation**. It starts with a quiz question.
3. Write the question and the answers. The circle beside an answer marks the right one. Set the seconds and the points on the right.
4. **+** adds slides: more questions, a leaderboard, a word cloud, a poll and others. There is nothing to save, it happens by itself.
5. Pick the colours under **Stage, all slides**. **Phone preview** shows what people will see.

**Present**

1. Choose **Present**, then **Open projector**, and put that window on the big screen in full screen. Keep the presenter window to yourself: it has your notes.
2. People scan the QR code, or open the address and type the 8 digits. No account or app. Before a quiz they choose a name and a picture for the leaderboard.
3. **Start with slide 1** begins. In a quiz, the same key goes on step by step: start the question, reveal the answer, next slide.
4. People answer with one tap. **It is final**, and faster right answers earn more points.
5. **End session** closes it.

| Key | What it does |
|---|---|
| `Space` or `→` | Go on: next slide, start the question, reveal the answer |
| `←` | Back |
| `J` | Show or put away the large join code |
| `H` | Hide or reveal results |
| `C` | Close or reopen voting |
| `?` | Every shortcut |

![The projector with a quiz result](images/projector.png)

**Afterwards**, the results of each session are in the presentation, with **Download CSV** for a spreadsheet.

**Good to know**

- The language follows each person's browser, English or Portuguese. Add `?lang=pt` or `?lang=en` to the address to choose.
- The names and answers people give are stored on your server until you delete them. Tell people so when it matters.
- Rehearse once with a phone on mobile data, not only on the Wi-Fi of the room.

## 4. Look after it

Inside the server, in the `burburinho` folder. Do both when nobody is presenting.

**Back up.** The server stops for a few seconds:

```bash
mkdir -p ~/burburinho-backups && chmod 700 ~/burburinho-backups
sudo docker compose stop
sudo docker run --rm --user 1000:1000 -v burburinho_data:/app/data localhost/burburinho tar -czf - -C /app/data . > ~/burburinho-backups/burburinho-$(date +%F-%H%M).tgz
sudo docker compose start
```

Copy the file to another computer: a backup on the same server is lost with it. Restoring is in [INSTALL.md](../INSTALL.md#restore).

**Update.** Back up first, then:

```bash
git pull && sudo docker compose up -d
```

**System updates:** Ubuntu installs security updates by itself. Restart the server now and then with `sudo reboot`; Burburinho comes back alone.

Everything else, such as other folders, a ready-made image or running without a container, is in [INSTALL.md](../INSTALL.md).
