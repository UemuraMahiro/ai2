import urllib.request

URL = 'http://127.0.0.1:5000/frontend/app/'

def main():
    print('Checking', URL)
    try:
        r = urllib.request.urlopen(URL, timeout=5)
        print('STATUS', r.getcode())
        body = r.read(800).decode('utf-8', errors='replace')
        print('BODY_PREVIEW:\n', body)
    except Exception as e:
        print('ERROR', type(e).__name__, e)

if __name__ == '__main__':
    main()
