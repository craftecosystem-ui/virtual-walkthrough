#!/usr/bin/env bash
# A browser in a network of its own, whose line the kernel holds back (both the museum on this machine and the internet beyond):
#   scripts/look/line.sh <Mbit/s> <address; `here:3202` for a museum on this machine> <quality>
set -euo pipefail
rate=$1 address=${2/here:/http://10.77.0.1:} tier=${3:-medium}
out=$(ip route show default | awk '{print $5; exit}')
if ! sudo ip netns list | grep -q visitor; then
  sudo ip netns add visitor
  sudo ip link add line0 type veth peer name line1 netns visitor
  sudo ip addr add 10.77.0.1/24 dev line0
  sudo ip link set line0 up
  sudo ip -n visitor addr add 10.77.0.2/24 dev line1
  sudo ip -n visitor link set line1 up
  sudo ip -n visitor link set lo up
  sudo ip -n visitor route add default via 10.77.0.1
  sudo sysctl -qw net.ipv4.ip_forward=1
  sudo iptables -t nat -A POSTROUTING -s 10.77.0.0/24 -o "$out" -j MASQUERADE
  sudo iptables -I FORWARD -i line0 -j ACCEPT
  sudo iptables -I FORWARD -o line0 -j ACCEPT
  sudo mkdir -p /etc/netns/visitor
  echo 'nameserver 1.1.1.1' | sudo tee /etc/netns/visitor/resolv.conf > /dev/null
  # whole packets, or the queue counts bundles of 64 kB as one
  sudo ethtool -K line0 tso off gso off gro off > /dev/null
  # until its addresses are settled the browser breaks off what it fetches (ERR_NETWORK_CHANGED)
  sleep 10
fi
sudo tc qdisc replace dev line0 root netem rate "${rate}mbit" delay 40ms limit 400
sudo tc qdisc show dev line0
sudo ip netns exec visitor sudo -u "$USER" env "PATH=$PATH" "SOFT=${SOFT:-}" "NAME=${NAME:-}" "EARLY=${EARLY:-}" "GO=${GO:-}" "RATE=$rate" node "$(dirname "$0")/line.mjs" "$address" "$tier"
