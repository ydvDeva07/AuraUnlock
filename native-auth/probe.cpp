#include "provider.h"
#include <credentialprovider.h>
#include <mfapi.h>
#include <mferror.h>
#include <mfidl.h>
#include <mfreadwrite.h>
#include <wrl/client.h>
#include <filesystem>
#include <iostream>
#include <cwchar>
#include <initializer_list>

using Microsoft::WRL::ComPtr;
using GetClassObject = HRESULT (WINAPI*)(REFCLSID,REFIID,void**);
using CanUnload = HRESULT (WINAPI*)();

int error(const wchar_t* reason, HRESULT hr) {
    std::wcerr << reason << L" (HRESULT 0x" << std::hex
               << static_cast<unsigned long>(hr) << L")\n";
    return 1;
}

int providerTest(const wchar_t* filename) {
    const auto path = std::filesystem::absolute(filename);
    HMODULE module = LoadLibraryExW(path.c_str(),nullptr,
        LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32);
    if (!module) return error(L"Could not load development DLL",HRESULT_FROM_WIN32(GetLastError()));
    auto getClass = reinterpret_cast<GetClassObject>(GetProcAddress(module,"DllGetClassObject"));
    auto canUnload = reinterpret_cast<CanUnload>(GetProcAddress(module,"DllCanUnloadNow"));
    if (!getClass || !canUnload) { FreeLibrary(module); return error(L"Missing COM exports",E_FAIL); }
    bool ok = true;
    {
        ComPtr<IClassFactory> factory;
        HRESULT hr = getClass(CLSID_AuraCredentialProvider,IID_PPV_ARGS(factory.GetAddressOf()));
        if (FAILED(hr)) { FreeLibrary(module); return error(L"Factory creation failed",hr); }
        ComPtr<ICredentialProvider> provider;
        hr = factory->CreateInstance(nullptr,IID_PPV_ARGS(provider.GetAddressOf()));
        if (FAILED(hr)) {
            factory.Reset(); FreeLibrary(module);
            return error(L"Provider creation failed",hr);
        }
        for (const auto scenario : {CPUS_LOGON,CPUS_UNLOCK_WORKSTATION}) {
            DWORD count=99, defaultIndex=0, fields=99;
            BOOL autoLogon=TRUE;
            ComPtr<ICredentialProviderCredential> tile;
            CREDENTIAL_PROVIDER_CREDENTIAL_SERIALIZATION incoming{};
            ok &= provider->SetUsageScenario(scenario,0)==S_OK;
            ok &= provider->GetCredentialCount(&count,&defaultIndex,&autoLogon)==S_OK;
            ok &= count==0 && defaultIndex==CREDENTIAL_PROVIDER_NO_DEFAULT && !autoLogon;
            ok &= provider->GetFieldDescriptorCount(&fields)==S_OK && fields==0;
            ok &= FAILED(provider->GetCredentialAt(0,tile.GetAddressOf())) && tile.Get()==nullptr;
            ok &= provider->SetSerialization(&incoming)==E_ACCESSDENIED;
        }
        ok &= provider->SetUsageScenario(CPUS_CREDUI,0)==E_NOTIMPL;
        ok &= provider->GetCredentialCount(nullptr,nullptr,nullptr)==E_POINTER;
        ok &= canUnload()==S_FALSE;
    }
    ok &= canUnload()==S_OK;
    FreeLibrary(module);
    std::wcout << (ok ? L"PASS: native COM provider denies authentication; no logon tile enabled.\n"
                      : L"FAIL: provider safety contract failed.\n");
    return ok ? 0 : 1;
}

struct MediaSession {
    ~MediaSession() { MFShutdown(); }
};
struct DeviceList {
    IMFActivate** items=nullptr;
    UINT32 count=0;
    ~DeviceList() {
        if (items) for (UINT32 i=0;i<count;++i) if(items[i]) items[i]->Release();
        CoTaskMemFree(items);
    }
};

int cameraProbe(bool capture) {
    HRESULT hr=MFStartup(MF_VERSION);
    if (FAILED(hr)) return error(L"Media Foundation unavailable",hr);
    MediaSession session;
    ComPtr<IMFAttributes> attributes;
    hr=MFCreateAttributes(attributes.GetAddressOf(),1);
    if (FAILED(hr)) return error(L"Camera attributes failed",hr);
    hr=attributes->SetGUID(MF_DEVSOURCE_ATTRIBUTE_SOURCE_TYPE,
                            MF_DEVSOURCE_ATTRIBUTE_SOURCE_TYPE_VIDCAP_GUID);
    if (FAILED(hr)) return error(L"Video device filter failed",hr);
    DeviceList devices;
    hr=MFEnumDeviceSources(attributes.Get(),&devices.items,&devices.count);
    if (FAILED(hr)) return error(L"Camera enumeration failed",hr);
    std::wcout << L"Native video devices: " << devices.count << L"\n";
    for (UINT32 i=0;i<devices.count;++i) {
        wchar_t* name=nullptr;
        UINT32 length=0;
        if (SUCCEEDED(devices.items[i]->GetAllocatedString(MF_DEVSOURCE_ATTRIBUTE_FRIENDLY_NAME,&name,&length))) {
            std::wcout << L"  [" << i << L"] " << name << L"\n";
        }
        CoTaskMemFree(name);
    }
    if (!capture) return 0;
    if (!devices.count) return error(L"No camera available",MF_E_NOT_FOUND);
    std::wcout << L"Opening the first camera briefly. No image will be saved.\n";
    ComPtr<IMFMediaSource> source;
    hr=devices.items[0]->ActivateObject(IID_PPV_ARGS(source.GetAddressOf()));
    if (FAILED(hr)) return error(L"Camera could not open",hr);
    ComPtr<IMFSourceReader> reader;
    hr=MFCreateSourceReaderFromMediaSource(source.Get(),nullptr,reader.GetAddressOf());
    bool received=false;
    if (SUCCEEDED(hr)) {
        hr=reader->SetStreamSelection(static_cast<DWORD>(MF_SOURCE_READER_ALL_STREAMS),FALSE);
        if (SUCCEEDED(hr)) hr=reader->SetStreamSelection(static_cast<DWORD>(MF_SOURCE_READER_FIRST_VIDEO_STREAM),TRUE);
        for (int i=0; SUCCEEDED(hr) && i<12 && !received; ++i) {
            DWORD flags=0;
            ComPtr<IMFSample> frame;
            hr=reader->ReadSample(static_cast<DWORD>(MF_SOURCE_READER_FIRST_VIDEO_STREAM),0,nullptr,&flags,nullptr,frame.GetAddressOf());
            if (flags & MF_SOURCE_READERF_ERROR) { hr=E_FAIL; break; }
            if (flags & MF_SOURCE_READERF_ENDOFSTREAM) break;
            received=SUCCEEDED(hr) && frame.Get()!=nullptr;
        }
    }
    reader.Reset();
    source->Shutdown();
    source.Reset();
    if (FAILED(hr)) return error(L"Camera frame acquisition failed",hr);
    if (!received) return error(L"No camera frame received",E_FAIL);
    std::wcout << L"PASS: native camera supplied a frame; frame discarded.\n";
    return 0;
}

int wmain(int argc,wchar_t** argv) {
    HRESULT hr=CoInitializeEx(nullptr,COINIT_MULTITHREADED);
    if (FAILED(hr)) return error(L"COM startup failed",hr);
    int result=0;
    if (argc==3 && std::wcscmp(argv[1],L"--self-test")==0) result=providerTest(argv[2]);
    else if (argc==2 && std::wcscmp(argv[1],L"--camera")==0) result=cameraProbe(false);
    else if (argc==2 && std::wcscmp(argv[1],L"--capture")==0) result=cameraProbe(true);
    else {
        std::wcout << L"AuraUnlock native development tool (not an authentication installer)\n"
                      L"  --camera : list video devices\n"
                      L"  --capture : receive and discard a camera frame\n"
                      L"  --self-test <DLL path> : verify provider stays fail-closed\n";
        if (argc>1) result=2;
    }
    CoUninitialize();
    return result;
}
