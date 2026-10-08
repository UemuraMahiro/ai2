package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

var (
	kernel         = syscall.NewLazyDLL("kernel32.dll")
	procLock       = kernel.NewProc("LockFileEx")
	procUnlock     = kernel.NewProc("UnlockFileEx")
	procMove       = kernel.NewProc("MoveFileExW")
	procVolumePath = kernel.NewProc("GetVolumePathNameW")
	procVolumeInfo = kernel.NewProc("GetVolumeInformationW")
	procDriveType  = kernel.NewProc("GetDriveTypeW")
)

func localNTFS(dir string) error {
	f, err := os.Open(dir)
	if err != nil {
		return err
	}
	defer f.Close()
	// Resolve junctions through the opened directory before validating its volume.
	final := make([]uint16, 32768)
	procFinal := kernel.NewProc("GetFinalPathNameByHandleW")
	n, _, callErr := procFinal.Call(f.Fd(), uintptr(unsafe.Pointer(&final[0])), uintptr(len(final)), 0)
	if n == 0 || n >= uintptr(len(final)) {
		return fmt.Errorf("resolve volume: %w", callErr)
	}
	real := syscall.UTF16ToString(final[:n])
	if strings.HasPrefix(real, `\\?\UNC\`) {
		return errors.New("network directory not supported")
	}
	real = strings.TrimPrefix(real, `\\?\`)
	p, err := syscall.UTF16PtrFromString(real)
	if err != nil {
		return err
	}
	volume := make([]uint16, 32768)
	ok, _, callErr := procVolumePath.Call(uintptr(unsafe.Pointer(p)), uintptr(unsafe.Pointer(&volume[0])), uintptr(len(volume)))
	if ok == 0 {
		return fmt.Errorf("volume path: %w", callErr)
	}
	drive, _, _ := procDriveType.Call(uintptr(unsafe.Pointer(&volume[0])))
	if drive != 3 {
		return errors.New("fixed local drive required")
	}
	fs := make([]uint16, 256)
	ok, _, callErr = procVolumeInfo.Call(uintptr(unsafe.Pointer(&volume[0])), 0, 0, 0, 0, 0, uintptr(unsafe.Pointer(&fs[0])), uintptr(len(fs)))
	if ok == 0 {
		return fmt.Errorf("volume information: %w", callErr)
	}
	if syscall.UTF16ToString(fs) != "NTFS" {
		return errors.New("NTFS required")
	}
	return nil
}

type OSLock struct {
	file       *os.File
	overlapped syscall.Overlapped
}

func acquireLock(dir string) (*OSLock, error) {
	f, err := os.OpenFile(filepath.Join(dir, "orders.lock"), os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return nil, err
	}
	lock := &OSLock{file: f}
	ok, _, callErr := procLock.Call(f.Fd(), 3, 0, 1, 0, uintptr(unsafe.Pointer(&lock.overlapped)))
	if ok == 0 {
		if closeErr := f.Close(); closeErr != nil {
			return nil, errors.Join(callErr, closeErr)
		}
		return nil, callErr
	}
	return lock, nil
}

func (l *OSLock) Close() error {
	ok, _, err := procUnlock.Call(l.file.Fd(), 0, 1, 0, uintptr(unsafe.Pointer(&l.overlapped)))
	closeErr := l.file.Close()
	if ok == 0 {
		return errors.Join(err, closeErr)
	}
	return closeErr
}

func replaceFile(from, to string) error {
	source, err := syscall.UTF16PtrFromString(from)
	if err != nil {
		return err
	}
	target, err := syscall.UTF16PtrFromString(to)
	if err != nil {
		return err
	}
	ok, _, callErr := procMove.Call(uintptr(unsafe.Pointer(source)), uintptr(unsafe.Pointer(target)), 0x1|0x8)
	if ok == 0 {
		return callErr
	}
	return nil
}
