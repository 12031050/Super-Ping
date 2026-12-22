// 鸿蒙 PoC：C++ NAPI 尝试多种方式读取邻居表 / MAC
// 目的：判断在三方应用沙箱内，哪种方式能拿到局域网邻居 MAC
// 注意：本文件未经真机编译验证，报错请把原文发回

#include "napi/native_api.h"

#include <arpa/inet.h>
#include <cerrno>
#include <cstring>
#include <fstream>
#include <linux/netlink.h>
#include <linux/rtnetlink.h>
#include <net/if.h>
#include <sstream>
#include <string>
#include <sys/socket.h>
#include <unistd.h>
#include <vector>

static std::string read_whole_file(const char *path) {
    std::ifstream f(path);
    if (!f.is_open()) {
        return "FAIL: cannot open (errno=" + std::to_string(errno) + ")";
    }
    std::ostringstream ss;
    ss << f.rdbuf();
    if (ss.str().empty()) {
        return "FAIL: empty file";
    }
    return "OK:\n" + ss.str();
}

// 从 /proc/net/arp 解析出 IP -> MAC
static std::string parse_arp(const std::string &raw) {
    std::istringstream in(raw);
    std::string line;
    std::getline(in, line); // 跳过表头
    std::ostringstream out;
    int found = 0;
    while (std::getline(in, line)) {
        std::istringstream ls(line);
        std::string ip, htype, flags, mac, mask, dev;
        if (!(ls >> ip >> htype >> flags >> mac >> mask >> dev)) continue;
        if (mac == "00:00:00:00:00:00") continue; // 未解析的跳过
        out << ip << " -> " << mac << "  [" << dev << "]\n";
        found++;
    }
    return found > 0 ? out.str() : "NO MAC ENTRIES PARSED";
}

// netlink RTM_GETNEIGH：向内核请求邻居表
static std::string read_neighbors_netlink() {
    int fd = socket(AF_NETLINK, SOCK_RAW, NETLINK_ROUTE);
    if (fd < 0) return "FAIL: socket() errno=" + std::to_string(errno);

    struct sockaddr_nl sa {};
    sa.nl_family = AF_NETLINK;
    if (bind(fd, (struct sockaddr *)&sa, sizeof(sa)) < 0) {
        close(fd);
        return "FAIL: bind() errno=" + std::to_string(errno);
    }

    struct {
        nlmsghdr nlh;
        ndmsg ndm;
    } req {};
    req.nlh.nlmsg_len = NLMSG_LENGTH(sizeof(ndmsg));
    req.nlh.nlmsg_type = RTM_GETNEIGH;
    req.nlh.nlmsg_flags = NLM_F_REQUEST | NLM_F_DUMP;
    req.nlh.nlmsg_seq = 1;
    req.ndm.ndm_family = AF_INET;

    if (send(fd, &req, req.nlh.nlmsg_len, 0) < 0) {
        close(fd);
        return "FAIL: send() errno=" + std::to_string(errno);
    }

    char buf[16384];
    std::ostringstream out;
    int found = 0;
    bool done = false;
    while (!done) {
        ssize_t len = recv(fd, buf, sizeof(buf), 0);
        if (len <= 0) break;
        for (nlmsghdr *nh = (nlmsghdr *)buf; NLMSG_OK(nh, (unsigned int)len);
             nh = NLMSG_NEXT(nh, len)) {
            if (nh->nlmsg_type == NLMSG_DONE) { done = true; break; }
            if (nh->nlmsg_type == NLMSG_ERROR) {
                out << "NLMSG_ERROR errno=" << errno << "\n";
                done = true;
                break;
            }
            if (nh->nlmsg_type != RTM_NEWNEIGH) continue;
            ndmsg *ndm = (ndmsg *)NLMSG_DATA(nh);
            if (ndm->ndm_family != AF_INET) continue;
            char ipbuf[INET_ADDRSTRLEN] = {0};
            struct rtattr *rta = RTM_RTA(ndm);
            int rtl = RTM_PAYLOAD(nh);
            for (; RTA_OK(rta, rtl); rta = RTA_NEXT(rta, rtl)) {
                if (rta->rta_type == NDA_DST) {
                    inet_ntop(AF_INET, RTA_DATA(rta), ipbuf, sizeof(ipbuf));
                }
                if (rta->rta_type == NDA_LLADDR && RTA_PAYLOAD(rta) >= 6) {
                    unsigned char *mac = (unsigned char *)RTA_DATA(rta);
                    char macbuf[32];
                    snprintf(macbuf, sizeof(macbuf), "%02x:%02x:%02x:%02x:%02x:%02x",
                             mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
                    if (std::string(macbuf) != "00:00:00:00:00:00") {
                        out << ipbuf << " -> " << macbuf << "\n";
                        found++;
                    }
                }
            }
        }
    }
    close(fd);
    return found > 0 ? out.str() : "NO ENTRIES (netlink read ok but empty)";
}

static std::string read_neighbor_table() {
    std::ostringstream out;

    out << "=== [1] /proc/net/arp ===\n";
    std::string arp = read_whole_file("/proc/net/arp");
    out << arp << "\n";
    if (arp.rfind("OK:", 0) == 0) out << "--- parsed ---\n" << parse_arp(arp.substr(3)) << "\n";

    out << "=== [2] /proc/net/neigh/wlan0 ===\n";
    out << read_whole_file("/proc/net/neigh/wlan0") << "\n";

    out << "=== [3] netlink RTM_GETNEIGH ===\n";
    out << read_neighbors_netlink() << "\n";

    return out.str();
}

static napi_value JsReadNeighborTable(napi_env env, napi_callback_info info) {
    std::string result = read_neighbor_table();
    napi_value ret;
    napi_create_string_utf8(env, result.c_str(), NAPI_AUTO_LENGTH, &ret);
    return ret;
}

static napi_value Init(napi_env env, napi_value exports) {
    napi_property_descriptor desc[] = {
        {"readNeighborTable", nullptr, JsReadNeighborTable, nullptr, nullptr, nullptr,
         napi_default, nullptr}};
    napi_define_properties(env, exports, sizeof(desc) / sizeof(desc[0]), desc);
    return exports;
}

static napi_module neighborProbeModule = {
    .nm_version = 1,
    .nm_flags = 0,
    .nm_filename = nullptr,
    .nm_register_func = Init,
    .nm_modname = "neighborprobe",
    .nm_priv = nullptr,
    .reserved = {0},
};

extern "C" __attribute__((constructor)) void RegisterNeighborProbe(void) {
    napi_module_register(&neighborProbeModule);
}
