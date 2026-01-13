from flask import Flask, request, send_file, Response
import requests
import io

app = Flask(__name__)

@app.route('/proxy')
def proxy():
    image_url = request.args.get('url')
    if not image_url:
        return "No URL provided", 400

    try:
        response = requests.get(image_url, stream=True)
        response.raise_for_status()

        content_type = response.headers.get('content-type', 'image/jpeg')
        image_data = io.BytesIO(response.content)
        return send_file(image_data, mimetype=content_type)

    except requests.exceptions.RequestException as e:
        print(f"Error fetching image: {e}")
        return "Failed to fetch image", 502

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=26540)
